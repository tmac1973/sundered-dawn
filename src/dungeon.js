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

  const T = { WALL: 0, FLOOR: 1, DOOR: 2, OPEN: 3, WATER: 4, SHALLOW: 5, LAVA: 6, DOWN: 7, UP: 8, ALTAR: 9, CHEST: 10, PILLAR: 11, GATE: 12, RUNEDOOR: 13, SEALED: 14, BRANCH: 15, ICE: 16, ICEWALL: 17 };
  const W = 60, H = 40;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
  const isDeep = t => t === T.WATER || t === T.LAVA;
  const solid = new Set([T.WALL, T.PILLAR, T.CHEST, T.RUNEDOOR, T.SEALED, T.ICEWALL]);
  const walkable = (t, fly) => !solid.has(t) && (fly || !isDeep(t));
  const opaque = t => t === T.WALL || t === T.DOOR || t === T.PILLAR || t === T.RUNEDOOR || t === T.SEALED || t === T.ICEWALL;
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

  function lakes(t, R, tile, count, keep) {
    for (let n = 0; n < count; n++) {
      const cx = R.int(6, W - 7), cy = R.int(6, H - 7), size = R.int(12, 42), set = new Set([idx(cx, cy)]);
      for (let k = 0; k < size * 3 && set.size < size; k++) {
        const c = R.pick([...set]), [dx, dy] = DIRS[R.int(0, 3)], x = (c % W) + dx, y = ((c / W) | 0) + dy;
        if (x > 1 && y > 1 && x < W - 2 && y < H - 2) set.add(idx(x, y));
      }
      const cells = [...set].filter(c => t[c] === T.FLOOR && !keep.has(c));
      if (cells.length > 5 && tryPlace(t, cells, tile) && tile === T.WATER)
        for (const c of cells) for (const [dx, dy] of DIRS) { const i = c + dx + dy * W; if (t[i] === T.FLOOR && !keep.has(i) && R.chance(0.75)) t[i] = T.SHALLOW; }
    }
  }

  function doors(t, R, p, keep) {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = idx(x, y);
      if (t[i] !== T.FLOOR || keep.has(i)) continue;
      const w = t[i - 1] === T.WALL && t[i + 1] === T.WALL, h = t[i - W] === T.WALL && t[i + W] === T.WALL;
      if (w === h) continue;
      const [a, b] = w ? [i - W, i + W] : [i - 1, i + 1], s = w ? 1 : W;
      const opens = [a, b].some(c => t[c] === T.FLOOR && (t[c - s] !== T.WALL || t[c + s] !== T.WALL));
      const near = [i - 1, i + 1, i - W, i + W].some(c => t[c] === T.DOOR);
      if (opens && !near && t[a] === T.FLOOR && t[b] === T.FLOOR && R.chance(p)) t[i] = T.DOOR;
    }
  }

  function dressRooms(t, R, rooms, theme, keep) {
    for (const r of rooms) {
      if (r.w < 6 || r.h < 6 || !R.chance(0.5)) continue;
      const kind = R.pick(['pillars', 'pillars', 'pool', 'ring']);
      if (kind === 'pillars') {
        for (let y = r.y + 1; y < r.y + r.h - 1; y += 2) for (let x = r.x + 1; x < r.x + r.w - 1; x += 3)
          if (t[idx(x, y)] === T.FLOOR && !keep.has(idx(x, y))) tryPlace(t, [idx(x, y)], T.PILLAR);
      } else {
        const [cx, cy] = centre(r), cells = [];
        for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
          if (kind === 'ring' && x === cx && y === cy) continue;
          if (kind === 'ring' && (x === cx || y === cy)) continue;
          if (t[idx(x, y)] === T.FLOOR && !keep.has(idx(x, y))) cells.push(idx(x, y));
        }
        tryPlace(t, cells, kind === 'ring' ? T.PILLAR : theme.liquid === 'lava' ? T.LAVA : T.WATER);
      }
    }
  }

  // ---- vaults: small hand-made maps from vaults.js ----
  const turn = m => Array.from(m[0], (_, x) => m.map(r => r[x]).reverse().join(''));
  function stamp(t, R, v, liquid) {
    let m = v.map; for (let k = R.int(0, 3); k--;) m = turn(m); if (R.chance(0.5)) m = m.map(r => [...r].reverse().join(''));
    const vw = m[0].length, vh = m.length; if (vw > W - 6 || vh > H - 6) return null;
    const x0 = R.int(2, W - 3 - vw), y0 = R.int(2, H - 3 - vh), old = t.slice(), cells = [], slots = { M: [], $: [], C: [], A: [] }, doors = [];
    m.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '?') return;
      const n = idx(x0 + i, y0 + j); cells.push(n); if (slots[c]) slots[c].push(n);
      if (c === '+') doors.push(n);
      t[n] = c === '#' ? T.WALL : c === '+' ? T.DOOR : c === '~' ? liquid : c === 'P' ? T.PILLAR : T.FLOOR;
    }));
    const own = new Set(cells);
    // Dig from each door to the nearest open floor, never through the vault itself.
    for (const d of doors) {
      const from = new Map([[d, -1]]), q = [d]; let end = -1;
      for (let h = 0; h < q.length && end < 0; h++) for (const [dx, dy] of DIRS.slice(0, 4)) {
        const n = q[h] + dx + dy * W, x = n % W, y = (n / W) | 0;
        if (!inside(x, y) || own.has(n) || from.has(n)) continue;
        from.set(n, q[h]); if (t[n] === T.FLOOR) { end = n; break; } q.push(n);
      }
      for (let n = end; n >= 0 && n !== d; n = from.get(n)) if (!walkable(t[n])) t[n] = T.FLOOR;
    }
    const start = t.findIndex(c => walkable(c)), d = flood(t, start % W, (start / W) | 0);
    if (doors.some(c => d[c] < 0) || t.some((c, i) => walkable(c) && d[i] < 0) || slots.C.some(c => !DIRS.some(([a, b]) => d[c + a + b * W] >= 0))) { t.forEach((_, i) => (t[i] = old[i])); return null; }
    return { id: v.id, cells, slots };
  }
  function placeVaults(t, R, place, plan, liquid) {
    const [branch] = DC.splitPlace(place), danger = DC.dangerOf(plan, place), theme = DC.themeFor(place).id, out = [];
    for (let n = R.int(1, 2); n--;) {
      const own = branch !== 'main' && !out.length; // a branch floor always tries one of its own vaults first
      const pool = DC.VAULTS.filter(v => (own ? v.places.includes(branch) : v.places.includes(theme) || v.places.includes(branch)) && v.danger[0] <= danger && v.danger[1] >= danger && !out.some(o => o.id === v.id));
      if (!pool.length) break;
      const v = R.weighted(pool, v => v.weight ?? 10);
      for (let k = 0; k < 40; k++) { const s = stamp(t, R, v, liquid); if (s) { if (s.cells.some(c => out.some(o => o.cells.includes(c)))) return null; out.push(s); break; } }
    }
    return out;
  }

  function tryGenerate(gameSeed, seed, place, plan) {
    const R = new Rng(seed), theme = DC.themeFor(place), throne = DC.isThrone(place), last = DC.isLast(place), t = new Array(W * H).fill(T.WALL);
    const style = DC.styleFor(gameSeed, place, plan), lay = DC.LAYOUTS[style], liquid = theme.liquid === 'lava' ? T.LAVA : T.WATER;
    const { rooms = [], extra = {} } = lay.gen(t, R, { theme, liquid, plan, place });
    connect(t, R);
    const vaults = lay.designed ? [] : placeVaults(t, R, place, plan, liquid);
    if (!vaults) return null;
    const keep = new Set(vaults.flatMap(v => v.cells));
    dressRooms(t, R, rooms.filter(r => !keep.has(idx(...centre(r)))), theme, keep);
    lakes(t, R, liquid, R.int(...(lay.lakes || [0, 3])), keep);
    doors(t, R, lay.doors ?? 0.55, keep);
    lay.seal?.(t, R, extra);
    if (plan?.uniques?.bride === place && !t.includes(T.WATER)) return null; // she needs somewhere to wait

    const floors = [];
    t.forEach((v, i) => { if (v === T.FLOOR) floors.push(i); });
    if (floors.length < 350) return null;
    // Stairs: open tiles only, as far apart as this layout allows.
    const roomy = floors.filter(i => !keep.has(i) && DIRS.every(([dx, dy]) => [T.FLOOR, T.SHALLOW].includes(t[i + dx + dy * W])));
    let up;
    if (extra.startRoom) { const [x, y] = centre(extra.startRoom); up = idx(x, y); if (t[up] !== T.FLOOR) return null; }
    else { if (!roomy.length) return null; up = R.pick(roomy); }
    t[up] = T.UP;
    const d = flood(t, up % W, (up / W) | 0);
    let down = -1;
    if (!throne && !last) {
      const far = Math.max(...roomy.map(i => d[i]));
      if (!(far >= 25)) return null;
      down = R.pick(roomy.filter(i => i !== up && d[i] >= far * 0.75));
      t[down] = T.DOWN;
    } else if (throne) {
      const [x, y] = extra.orb;
      if (plan?.finale === 'deep') { down = idx(x, y); t[down] = T.GATE; }
      if (d[idx(x, y)] < 15 || extra.phyl.some(([a, b]) => d[idx(a, b)] < 5)) return null;
    }
    // The sealed room is the one place that may be out of reach. Its door must not be.
    const sealed = i => { const s = extra.door && extra.hall, x = i % W, y = (i / W) | 0; return s && x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h; };
    if (t.some((v, i) => walkable(v) && d[i] < 0 && !sealed(i))) return null;
    if (extra.door && !(d[extra.door] >= 12 || DIRS.slice(0, 4).some(([a, b]) => d[extra.door + a + b * W] >= 12))) return null;
    if (extra.door && t.some((v, i) => sealed(i) && d[i] >= 0)) return null;
    const [branch, n] = DC.splitPlace(place), P = DC.PLACES[branch], way = DC.branchAt(plan, place);
    const exits = [{ at: up, dir: 'up', to: n > 1 ? `${branch}:${n - 1}` : branch === 'main' ? null : `main:${plan?.branches?.find(b => b.id === branch)?.from ?? 11}` }];
    if (way) {
      const e = flood(t, down % W, (down / W) | 0), spots = roomy.filter(i => t[i] === T.FLOOR && d[i] >= 10 && e[i] >= 10); if (!spots.length) return null;
      const at = R.pick(spots); t[at] = T.BRANCH; exits.push({ at, dir: 'branch', to: `${way.id}:1` });
    }
    if (P.finish && !P.finish(t, R, { up, down, keep, extra, n })) return null;
    if (down >= 0) exits.push({ at: down, dir: 'down', to: `${branch}:${n + 1}` });
    return { place, theme: theme.id, style, seed, t, rooms, exits, dist: d, extra, vaults };
  }

  // Main floors keep the bare number in their seed, so old seeds still give the same dungeon.
  const seedKey = place => (place.startsWith('main:') ? +place.slice(5) : place);
  function generate(gameSeed, place, plan) {
    for (let n = 0; n < 200; n++) {
      const l = tryGenerate(gameSeed, hashSeed(gameSeed, seedKey(place), n), place, plan);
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

  DC.gen = { carve, carveRoom, centre, corridor, connect, tryPlace };
  Object.assign(DC, { Rng, hashSeed, T, W, H, DIRS, walkable, opaque, isDeep, idx, inside, flood, generate, seedKey, fov, line });
})();
