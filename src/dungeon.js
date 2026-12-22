// Seeded RNG and level layout. No monsters, items or drawing here: see game.js and tiles.js.
(() => {
  const DC = (globalThis.DC ??= {});

  class Rng {
    constructor(seed) { this.s = seed >>> 0; }
    next() {
      this.s = (this.s + 0x6d2b79f5) >>> 0;
      let t = this.s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); } // inclusive
    chance(p) { return this.next() < p; }
    pick(a) { return a[Math.floor(this.next() * a.length)]; }
    dice(n, d) { let t = 0; for (let i = 0; i < n; i++) t += this.int(1, Math.max(1, Math.round(d))); return t; }
    weighted(list, w) {
      let r = this.next() * list.reduce((a, x) => a + w(x), 0);
      for (const x of list) if ((r -= w(x)) < 0) return x;
      return list[list.length - 1];
    }
    shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  }
  const hashSeed = (...parts) => {
    let h = 2166136261;
    for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return (h ^ (h >>> 13)) >>> 0;
  };

  const T = { WALL: 0, FLOOR: 1, DOOR: 2, OPEN: 3, WATER: 4, SHALLOW: 5, LAVA: 6, DOWN: 7, UP: 8, ALTAR: 9, CHEST: 10, PILLAR: 11 };
  const W = 60, H = 40;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
  const isDeep = t => t === T.WATER || t === T.LAVA;
  const walkable = (t, fly) => t !== T.WALL && t !== T.PILLAR && t !== T.CHEST && (fly || !isDeep(t));
  const opaque = t => t === T.WALL || t === T.DOOR || t === T.PILLAR;
  const idx = (x, y) => y * W + x;
  const inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;

  // Breadth-first distances from a tile, or -1 where unreachable. Chests count as reachable ends.
  function flood(t, sx, sy, fly = false) {
    const d = new Int16Array(W * H).fill(-1), q = [idx(sx, sy)];
    d[q[0]] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], cx = c % W, cy = (c / W) | 0;
      if (t[c] === T.CHEST) continue;
      for (const [dx, dy] of DIRS) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const n = idx(x, y);
        if (d[n] < 0 && (walkable(t[n], fly) || t[n] === T.CHEST)) { d[n] = d[c] + 1; q.push(n); }
      }
    }
    return d;
  }

  const carve = (t, x, y) => { if (inside(x, y) && t[idx(x, y)] !== T.FLOOR) t[idx(x, y)] = T.FLOOR; };
  function carveRoom(t, r, R) {
    const cx = r.x + (r.w - 1) / 2, cy = r.y + (r.h - 1) / 2;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (r.shape === 'oval' && ((x - cx) / (r.w / 2)) ** 2 + ((y - cy) / (r.h / 2)) ** 2 > 1.05) continue;
      if (r.shape === 'cross' && Math.abs(x - cx) > r.w / 5 && Math.abs(y - cy) > r.h / 5) continue;
      carve(t, x, y);
    }
  }
  const centre = r => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
  function corridor(t, R, [x, y], [tx, ty], wide = 0) {
    let horiz = R.chance(0.5);
    const dig = () => { carve(t, x, y); if (wide) carve(t, x + (horiz ? 0 : 1), y + (horiz ? 1 : 0)); };
    for (let turn = 0; turn < 2; turn++, horiz = !horiz) {
      if (horiz) while (x !== tx) { dig(); x += Math.sign(tx - x); }
      else while (y !== ty) { dig(); y += Math.sign(ty - y); }
    }
    carve(t, x, y);
  }

  function genRooms(t, R, area = { x: 1, y: 1, w: W - 2, h: H - 2 }, tries = 110) {
    const rooms = [];
    for (let i = 0; i < tries && rooms.length < 15; i++) {
      const w = R.int(4, 11), h = R.int(4, 8);
      if (w > area.w || h > area.h) continue;
      const r = { w, h, x: R.int(area.x, area.x + area.w - w), y: R.int(area.y, area.y + area.h - h) };
      if (rooms.some(o => r.x < o.x + o.w + 2 && o.x < r.x + r.w + 2 && r.y < o.y + o.h + 2 && o.y < r.y + r.h + 2)) continue;
      r.shape = w > 5 && h > 5 ? R.pick(['rect', 'rect', 'oval', 'cross']) : 'rect';
      rooms.push(r);
    }
    for (const r of rooms) carveRoom(t, r, R);
    // Minimum spanning tree, plus a few loops so there is always a way to flank or flee.
    const dist = (a, b) => { const [ax, ay] = centre(a), [bx, by] = centre(b); return Math.abs(ax - bx) + Math.abs(ay - by); };
    const inTree = [rooms[0]], rest = rooms.slice(1);
    while (rest.length) {
      let best = null;
      for (const a of inTree) for (const b of rest) { const d = dist(a, b); if (!best || d < best.d) best = { a, b, d }; }
      corridor(t, R, centre(best.a), centre(best.b), R.chance(0.15));
      inTree.push(best.b); rest.splice(rest.indexOf(best.b), 1);
    }
    for (let i = 0; i < 3 && rooms.length > 3; i++) {
      const a = R.pick(rooms), b = rooms.filter(o => o !== a).sort((p, q) => dist(a, p) - dist(a, q))[R.int(1, 2)];
      if (b) corridor(t, R, centre(a), centre(b));
    }
    return rooms;
  }

  function genHalls(t, R) {
    const rooms = [], cuts = [];
    const split = (x, y, w, h, d) => {
      const horiz = w < h * 1.4 ? true : h < w * 0.6 ? false : R.chance(0.5), len = horiz ? h : w;
      if (d > 4 || len < 14) {
        const r = { x: x + 1, y: y + 1, w: w - 2 - R.int(0, 2), h: h - 2 - R.int(0, 1), shape: 'rect' };
        carveRoom(t, r, R); rooms.push(r); return r;
      }
      const c = R.int(6, len - 7);
      const a = horiz ? split(x, y, w, c, d + 1) : split(x, y, c, h, d + 1);
      const b = horiz ? split(x, y + c, w, h - c, d + 1) : split(x + c, y, w - c, h, d + 1);
      cuts.push([a, b]);
      return R.chance(0.5) ? a : b;
    };
    split(0, 0, W, H, 0);
    for (const [a, b] of cuts) corridor(t, R, centre(a), centre(b));
    for (let i = 0; i < 4; i++) corridor(t, R, centre(R.pick(rooms)), centre(R.pick(rooms)));
    return rooms;
  }

  function genCave(t, R, x0 = 1, x1 = W - 2) {
    for (let y = 1; y < H - 1; y++) for (let x = x0; x <= x1; x++) if (R.chance(0.56)) t[idx(x, y)] = T.FLOOR;
    for (let pass = 0; pass < 5; pass++) {
      const o = t.slice();
      for (let y = 1; y < H - 1; y++) for (let x = x0; x <= x1; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (o[idx(x + dx, y + dy)] === T.WALL) n++;
        t[idx(x, y)] = n >= 5 ? T.WALL : T.FLOOR;
      }
    }
    return [];
  }

  // Join every separate region to the largest one, and fill tiny pockets.
  function connect(t, R) {
    const comp = new Int16Array(W * H).fill(-1), regions = [];
    for (let i = 0; i < t.length; i++) if (walkable(t[i]) && comp[i] < 0) {
      const d = flood(t, i % W, (i / W) | 0), cells = [];
      for (let j = 0; j < d.length; j++) if (d[j] >= 0) { comp[j] = regions.length; cells.push(j); }
      regions.push(cells);
    }
    regions.sort((a, b) => b.length - a.length);
    const main = regions[0];
    for (const reg of regions.slice(1)) {
      if (reg.length < 12) { for (const c of reg) t[c] = T.WALL; continue; }
      let best = null;
      for (let k = 0; k < 60; k++) {
        const a = R.pick(reg), b = R.pick(main), d = Math.abs(a % W - b % W) + Math.abs(((a / W) | 0) - ((b / W) | 0));
        if (!best || d < best.d) best = { a, b, d };
      }
      corridor(t, R, [best.a % W, (best.a / W) | 0], [best.b % W, (best.b / W) | 0]);
      main.push(...reg);
    }
  }

  // Puts tiles down only if everything that was walkable (and is not covered) stays joined up.
  function tryPlace(t, cells, tile) {
    const old = cells.map(c => t[c]);
    cells.forEach(c => (t[c] = tile));
    const start = t.findIndex(v => walkable(v));
    if (start >= 0) {
      const d = flood(t, start % W, (start / W) | 0);
      if (t.every((v, i) => !walkable(v) || d[i] >= 0)) return true;
    }
    cells.forEach((c, i) => (t[c] = old[i]));
    return false;
  }

  function lakes(t, R, tile, count) {
    for (let n = 0; n < count; n++) {
      const cx = R.int(6, W - 7), cy = R.int(6, H - 7), size = R.int(12, 42), set = new Set([idx(cx, cy)]);
      for (let k = 0; k < size * 3 && set.size < size; k++) {
        const c = R.pick([...set]), [dx, dy] = DIRS[R.int(0, 3)], x = (c % W) + dx, y = ((c / W) | 0) + dy;
        if (x > 1 && y > 1 && x < W - 2 && y < H - 2) set.add(idx(x, y));
      }
      const cells = [...set].filter(c => t[c] === T.FLOOR);
      if (cells.length > 5 && tryPlace(t, cells, tile) && tile === T.WATER)
        for (const c of cells) for (const [dx, dy] of DIRS) { const i = c + dx + dy * W; if (t[i] === T.FLOOR && R.chance(0.75)) t[i] = T.SHALLOW; }
    }
  }

  function doors(t, R, p) {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = idx(x, y);
      if (t[i] !== T.FLOOR) continue;
      const w = t[i - 1] === T.WALL && t[i + 1] === T.WALL, h = t[i - W] === T.WALL && t[i + W] === T.WALL;
      if (w === h) continue;
      const [a, b] = w ? [i - W, i + W] : [i - 1, i + 1], s = w ? 1 : W;
      const opens = [a, b].some(c => t[c] === T.FLOOR && (t[c - s] !== T.WALL || t[c + s] !== T.WALL));
      const near = [i - 1, i + 1, i - W, i + W].some(c => t[c] === T.DOOR);
      if (opens && !near && t[a] === T.FLOOR && t[b] === T.FLOOR && R.chance(p)) t[i] = T.DOOR;
    }
  }

  function dressRooms(t, R, rooms, theme) {
    for (const r of rooms) {
      if (r.w < 6 || r.h < 6 || !R.chance(0.5)) continue;
      const kind = R.pick(['pillars', 'pillars', 'pool', 'ring']);
      if (kind === 'pillars') {
        for (let y = r.y + 1; y < r.y + r.h - 1; y += 2) for (let x = r.x + 1; x < r.x + r.w - 1; x += 3)
          if (t[idx(x, y)] === T.FLOOR) tryPlace(t, [idx(x, y)], T.PILLAR);
      } else {
        const [cx, cy] = centre(r), cells = [];
        for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
          if (kind === 'ring' && x === cx && y === cy) continue;
          if (kind === 'ring' && (x === cx || y === cy)) continue;
          if (t[idx(x, y)] === T.FLOOR) cells.push(idx(x, y));
        }
        tryPlace(t, cells, kind === 'ring' ? T.PILLAR : theme.liquid === 'lava' ? T.LAVA : T.WATER);
      }
    }
  }

  // The final floor: a throne hall with the Orb, two chapels holding phylacteries, and a random approach.
  function genThrone(t, R) {
    const hw = R.int(21, 27), hh = R.int(13, 16), hall = { x: (W - hw) >> 1, y: 3, w: hw, h: hh };
    carveRoom(t, hall, R);
    const cx = W >> 1, bottom = hall.y + hall.h;
    const lower = genRooms(t, R, { x: 2, y: bottom + 4, w: W - 4, h: H - bottom - 6 }, 90);
    const start = lower.reduce((a, b) => (b.y + b.h > a.y + a.h ? b : a));
    const gate = lower.reduce((a, b) => (Math.abs(centre(b)[0] - cx) < Math.abs(centre(a)[0] - cx) ? b : a));
    corridor(t, R, centre(gate), [cx, bottom + 1]);
    for (let y = bottom; y <= bottom + 1; y++) carve(t, cx, y);
    const phyl = [];
    for (const side of [0, 1]) {
      const w = R.int(6, 8), h = R.int(6, 9), room = { w, h, x: side ? W - 3 - w : 2, y: R.int(4, 9), shape: R.pick(['rect', 'oval']) };
      carveRoom(t, room, R);
      corridor(t, R, centre(room), [side ? hall.x + hall.w - 2 : hall.x + 1, centre(room)[1]]);
      const same = lower.filter(r => (centre(r)[0] > cx) === !!side);
      if (same.length) corridor(t, R, centre(room), centre(R.pick(same)));
      phyl.push(centre(room));
    }
    const step = R.int(3, 4);
    for (let y = hall.y + 3; y < bottom - 1; y += R.pick([3, 4])) for (let x = 3; x < hall.w / 2 - 2; x += step)
      for (const px of [cx - x, cx + x]) if (px > hall.x && px < hall.x + hall.w - 1) tryPlace(t, [idx(px, y)], T.PILLAR);
    connect(t, R);
    return { rooms: lower, hall, phyl, orb: [cx, hall.y + 1], boss: [cx, hall.y + 3], startRoom: start };
  }

  function tryGenerate(seed, place, plan) {
    const R = new Rng(seed), theme = DC.themeFor(place), throne = DC.isThrone(place), t = new Array(W * H).fill(T.WALL);
    let rooms = [], extra = {}, style = throne ? 'throne' : R.pick(theme.gens);
    if (style === 'rooms') rooms = genRooms(t, R);
    else if (style === 'halls') rooms = genHalls(t, R);
    else if (style === 'cave') genCave(t, R);
    else if (style === 'mixed') { genCave(t, R, 1, 30); rooms = genRooms(t, R, { x: 32, y: 1, w: W - 34, h: H - 2 }); }
    else { extra = genThrone(t, R); rooms = extra.rooms; }
    connect(t, R);
    dressRooms(t, R, rooms, theme);
    lakes(t, R, theme.liquid === 'lava' ? T.LAVA : T.WATER, style === 'throne' ? 1 : style === 'cave' ? R.int(3, 5) : R.int(0, 3));
    doors(t, R, style === 'cave' ? 0.1 : 0.55);

    const floors = [];
    t.forEach((v, i) => { if (v === T.FLOOR) floors.push(i); });
    if (floors.length < 350) return null;
    // Stairs: open tiles only, as far apart as this layout allows.
    const roomy = floors.filter(i => DIRS.every(([dx, dy]) => [T.FLOOR, T.SHALLOW].includes(t[i + dx + dy * W])));
    let up;
    if (extra.startRoom) { const [x, y] = centre(extra.startRoom); up = idx(x, y); if (t[up] !== T.FLOOR) return null; }
    else up = R.pick(roomy.length ? roomy : floors);
    t[up] = T.UP;
    const d = flood(t, up % W, (up / W) | 0);
    let down = -1;
    if (!throne) {
      const far = Math.max(...roomy.map(i => d[i]));
      if (!(far >= 25)) return null;
      down = R.pick(roomy.filter(i => i !== up && d[i] >= far * 0.75));
      t[down] = T.DOWN;
    } else {
      const [x, y] = extra.orb;
      if (d[idx(x, y)] < 15 || extra.phyl.some(([a, b]) => d[idx(a, b)] < 5)) return null;
    }
    if (t.some((v, i) => walkable(v) && d[i] < 0)) return null;
    const [branch, n] = DC.splitPlace(place), exits = [{ at: up, dir: 'up', to: n > 1 ? `${branch}:${n - 1}` : null }];
    if (down >= 0) exits.push({ at: down, dir: 'down', to: `${branch}:${n + 1}` });
    return { place, theme: theme.id, style, seed, t, rooms, exits, dist: d, extra };
  }

  // Main floors keep the bare number in their seed, so old seeds still give the same dungeon.
  const seedKey = place => (place.startsWith('main:') ? +place.slice(5) : place);
  function generate(gameSeed, place, plan) {
    for (let n = 0; n < 200; n++) {
      const l = tryGenerate(hashSeed(gameSeed, seedKey(place), n), place, plan);
      if (l) return l;
    }
    throw new Error(`Could not generate ${place} for seed ${gameSeed}`);
  }

  // Shadowcasting field of view; returns a Uint8Array of visible tiles.
  const OCT = [[1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1], [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1]];
  function fov(t, px, py, rad) {
    const v = new Uint8Array(W * H);
    v[idx(px, py)] = 1;
    const cast = (row, s, e, xx, xy, yx, yy) => {
      if (s < e) return;
      let ns = s;
      for (let j = row; j <= rad; j++) {
        let blocked = false;
        for (let dx = -j, dy = -j; dx <= 0; dx++) {
          const l = (dx - 0.5) / (dy + 0.5), r = (dx + 0.5) / (dy - 0.5);
          if (s < r) continue;
          if (e > l) break;
          const x = px + dx * xx + dy * xy, y = py + dx * yx + dy * yy;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          if (dx * dx + dy * dy <= rad * rad + rad) v[idx(x, y)] = 1;
          const o = opaque(t[idx(x, y)]);
          if (blocked) { if (o) ns = r; else { blocked = false; s = ns; } }
          else if (o && j < rad) { blocked = true; cast(j + 1, s, l, xx, xy, yx, yy); ns = r; }
        }
        if (blocked) break;
      }
    };
    for (const o of OCT) cast(1, 1, 0, ...o);
    return v;
  }

  // Tiles from a to b, excluding a. Tries both roundings, so a visible target nearly always has a clear path.
  function line(t, ax, ay, bx, by) {
    const trace = bias => {
      const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)), out = [];
      for (let i = 1; i <= n; i++) out.push([Math.round(ax + ((bx - ax) * i) / n + bias), Math.round(ay + ((by - ay) * i) / n + bias)]);
      if (n) out[n - 1] = [bx, by];
      return out;
    };
    for (const b of [0, 0.01, -0.01, 0.3, -0.3]) {
      const p = trace(b);
      if (p.slice(0, -1).every(([x, y]) => !opaque(t[idx(x, y)]))) return p;
    }
    return trace(0);
  }

  Object.assign(DC, { Rng, hashSeed, T, W, H, DIRS, walkable, opaque, isDeep, idx, inside, flood, generate, seedKey, fov, line });
})();
