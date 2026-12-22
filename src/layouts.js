// Floor layouts. Each gen(t, R, ctx) digs tiles into t and returns { rooms, extra }.
// Pieces need not join up: dungeon.js connects them, then adds vaults, lakes and doors.
(() => {
  const DC = globalThis.DC, { T, W, H, DIRS, idx, inside } = DC, { carve, carveRoom, centre, corridor, connect, tryPlace } = DC.gen;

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

  // ---- shared helpers ----
  const put = (t, x, y, v) => { if (inside(x, y)) t[idx(x, y)] = v; };
  const box = (t, x, y, w, h, v = T.FLOOR) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) put(t, a, b, v); };
  // Joins points by the shortest set of links, plus a few extra ones.
  function linkAll(pts, link, R, extra) {
    const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), tree = [pts[0]], rest = pts.slice(1);
    while (rest.length) {
      let best = null; for (const a of tree) for (const b of rest) if (!best || d(a, b) < best.d) best = { a, b, d: d(a, b) };
      link(best.a, best.b); tree.push(best.b); rest.splice(rest.indexOf(best.b), 1);
    }
    for (let i = 0; i < extra && pts.length > 3; i++) { const a = R.pick(pts), b = pts.filter(p => p !== a).sort((p, q) => d(a, p) - d(a, q))[R.int(1, 2)]; link(a, b); }
  }
  // Points spread out over the map, no two closer than gap.
  function scatter(R, n, gap, mx = 6, my = 5) {
    const out = []; for (let k = 0; k < 400 && out.length < n; k++) { const p = [R.int(mx, W - 1 - mx), R.int(my, H - 1 - my)]; if (!out.some(q => Math.hypot(q[0] - p[0], (q[1] - p[1]) * 1.3) < gap)) out.push(p); }
    return out;
  }

  // Corridors two tiles wide. Dead ends are opened until few remain.
  function genMaze(t, R) {
    const cw = 19, ch = 13, at = (x, y) => [2 + x * 3, 1 + y * 3], open = new Map(), key = (x, y) => y * cw + x;
    const dig = (x, y, dx, dy) => { const [a, b] = at(x, y); box(t, a + (dx < 0 ? -1 : dx * 2), b + (dy < 0 ? -1 : dy * 2), dx ? 1 : 2, dy ? 1 : 2); for (const [k, v] of [[key(x, y), [dx, dy]], [key(x + dx, y + dy), [-dx, -dy]]]) open.set(k, [...(open.get(k) || []), v]); };
    const ok = (x, y) => x >= 0 && y >= 0 && x < cw && y < ch, seen = new Set([0]), stack = [[0, 0]];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) box(t, ...at(x, y), 2, 2);
    while (stack.length) {
      const [x, y] = stack[stack.length - 1], n = DIRS.slice(0, 4).filter(([a, b]) => ok(x + a, y + b) && !seen.has(key(x + a, y + b)));
      if (!n.length) { stack.pop(); continue; }
      const [dx, dy] = R.pick(n); dig(x, y, dx, dy); seen.add(key(x + dx, y + dy)); stack.push([x + dx, y + dy]);
    }
    const ends = R.shuffle([...open].filter(([, v]) => v.length === 1).map(([k]) => k)), leave = R.int(4, 8);
    for (const k of ends.slice(leave)) { const x = k % cw, y = (k / cw) | 0, n = DIRS.slice(0, 4).filter(([a, b]) => ok(x + a, y + b) && !open.get(k).some(([p, q]) => p === a && q === b)); if (n.length) dig(x, y, ...R.pick(n)); }
    const rooms = scatter(R, R.int(4, 6), 13, 7, 6).map(([x, y]) => ({ x: x - 4, y: y - 3, w: R.int(7, 9), h: R.int(5, 7), shape: 'rect' }));
    for (const r of rooms) carveRoom(t, r, R);
    return { rooms };
  }

  function genIslands(t, R, { liquid }) {
    box(t, 1, 1, W - 2, H - 2, liquid);
    const pts = scatter(R, R.int(8, 10), 12), size = pts.map(() => R.int(5, 7));
    pts.forEach(([x, y], i) => { const a = R.next() * 6, s = size[i]; for (let b = y - s; b <= y + s; b++) for (let c = x - s - 2; c <= x + s + 2; c++) { const r = Math.hypot((c - x) / 1.25, b - y), ang = Math.atan2(b - y, c - x); if (r < s * (0.78 + 0.2 * Math.sin(ang * 3 + a))) put(t, c, b, T.FLOOR); } });
    if (liquid === T.WATER) for (let i = 0; i < t.length; i++) if (t[i] === T.WATER && DIRS.some(([a, b]) => t[i + a + b * W] === T.FLOOR) && R.chance(0.6)) t[i] = T.SHALLOW;
    linkAll(pts, (a, b) => corridor(t, R, a, b, 1), R, 3);
    return { rooms: [] };
  }

  // Two loops, one inside the other, with rooms between them.
  function genRing(t, R) {
    const loop = (x, y, w, h) => { box(t, x, y, w, 2); box(t, x, y + h - 2, w, 2); box(t, x, y, 2, h); box(t, x + w - 2, y, 2, h); };
    const ox = R.int(2, 3), oy = 2, ow = W - 2 * ox, oh = H - 4, ix = R.int(14, 16), iy = R.int(12, 13), iw = W - 2 * ix, ih = H - 2 * iy;
    loop(ox, oy, ow, oh); loop(ix, iy, iw, ih);
    const rooms = [], add = (x, y, w, h) => { const r = { x, y, w, h, shape: w > 5 && h > 5 ? R.pick(['rect', 'oval']) : 'rect' }; carveRoom(t, r, R); rooms.push(r); return r; };
    for (const top of [true, false]) for (let x = ix; x < ix + iw - 5; x += R.int(9, 11)) { const h = R.int(4, 6), w = R.int(5, 7), r = add(x, top ? oy + 3 : H - 5 - h, w, h), [cx, cy] = centre(r); corridor(t, R, [cx, cy], R.chance(0.5) ? [cx, top ? oy + 1 : H - 4] : [cx, top ? iy : iy + ih - 1]); }
    for (const left of [true, false]) for (let y = iy; y < iy + ih - 4; y += 8) { const w = R.int(6, 8), r = add(left ? ox + 3 : W - ox - 3 - w, y, w, R.int(5, 6)), [cx, cy] = centre(r); corridor(t, R, [cx, cy], [left ? ox + 1 : W - ox - 2, cy]); }
    add(ix + 5, iy + 4, iw - 10, ih - 8); const mid = centre(rooms[rooms.length - 1]); corridor(t, R, mid, [mid[0], iy]);
    for (let i = R.int(4, 6); i--;) { if (R.chance(0.5)) { const x = R.int(ix + 1, ix + iw - 3), top = R.chance(0.5); box(t, x, top ? oy : iy + ih - 2, 1, iy - oy + 2); } else { const y = R.int(iy + 1, iy + ih - 3), l = R.chance(0.5); box(t, l ? ox : ix + iw - 2, y, ix - ox + 2, 1); } }
    return { rooms };
  }

  function genGreatHall(t, R) {
    const w = R.int(34, 44), h = R.int(15, 18), hall = { x: (W - w) >> 1, y: (H - h) >> 1, w, h, shape: 'rect' }; carveRoom(t, hall, R);
    const sx = R.int(4, 6), sy = R.int(4, 5); for (let y = hall.y + 2; y < hall.y + h - 1; y += sy) for (let x = hall.x + 3; x < hall.x + w - 2; x += sx) { put(t, x, y, T.PILLAR); if (sx > 4) put(t, x + 1, y, T.PILLAR); }
    const up = genRooms(t, R, { x: 2, y: 2, w: W - 4, h: hall.y - 3 }, 60), down = genRooms(t, R, { x: 2, y: hall.y + h + 1, w: W - 4, h: H - hall.y - h - 3 }, 60);
    for (const [list, y] of [[up, hall.y], [down, hall.y + h - 1]]) for (const r of R.shuffle([...list]).slice(0, 3)) { const [cx, cy] = centre(r); corridor(t, R, [cx, cy], [Math.max(hall.x + 1, Math.min(hall.x + w - 2, cx)), y]); }
    return { rooms: [...up, ...down] };
  }

  function genRiver(t, R, { liquid }) {
    let rooms = []; if (R.chance(0.5)) genCave(t, R); else rooms = genRooms(t, R);
    let x = R.int(24, 35); const mid = [];
    for (let y = 1; y < H - 1; y++) {
      x = Math.max(16, Math.min(43, x + R.pick([-1, -1, 0, 0, 1, 1]))); mid[y] = x;
      for (let a = x - 3; a <= x + 4; a++) put(t, a, y, a === x - 3 || a === x + 4 ? T.FLOOR : liquid === T.WATER && (a === x - 2 || a === x + 3) ? T.SHALLOW : liquid);
    }
    const n = R.int(3, 4); for (let i = 0; i < n; i++) { const y = R.int(3, 7) + Math.floor((i * (H - 8)) / n); for (const b of [y, y + 1]) for (let a = mid[y] - 6; a <= mid[y] + 7; a++) put(t, a, b, T.FLOOR); }
    return { rooms: rooms.filter(r => r.x > 47 || r.x + r.w < 14) };
  }

  function genForest(t, R, { thick = 0.09 } = {}) {
    const wob = Array.from({ length: 8 }, () => R.next() * 6), glades = scatter(R, R.int(4, 6), 13).map(p => [...p, R.int(3, 5)]);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y), rough = 2.2 + 1.6 * Math.sin(x * 0.35 + wob[0]) * Math.sin(y * 0.4 + wob[1]);
      if (edge < rough) continue;
      const clump = Math.sin(x * 0.55 + wob[2]) + Math.sin(y * 0.7 + wob[3]) + Math.sin((x + y) * 0.4 + wob[4]), glade = glades.some(([a, b, r]) => Math.hypot(a - x, b - y) < r);
      put(t, x, y, !glade && R.chance(thick + Math.max(0, clump) * 0.13) ? T.PILLAR : T.FLOOR);
    }
    return { rooms: [] };
  }

  // Angular pieces with walls between them, like a broken plate.
  function genShards(t, R) {
    const pts = scatter(R, R.int(6, 9), 14, 5, 4);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const d = pts.map(p => Math.hypot(p[0] - x, (p[1] - y) * 1.15)).sort((a, b) => a - b);
      if (d[1] - d[0] > 2.4 && d[0] < 13) put(t, x, y, R.chance(0.025) ? T.PILLAR : T.FLOOR);
    }
    linkAll(pts, (a, b) => corridor(t, R, a, b, R.chance(0.3)), R, 3);
    return { rooms: [] };
  }

  // Streets with buildings between them.
  function genBlocks(t, R) {
    box(t, 1, 1, W - 2, H - 2); const rooms = [];
    const cuts = (len, lo, hi) => { const c = []; for (let p = 3; p < len - 8;) { let n = R.int(lo, hi); if (len - 3 - (p + n) < lo + 2) n = len - 3 - p; c.push([p, n]); p += n + 2; } return c; };
    for (const [y, h] of cuts(H, 6, 9)) for (const [x, w] of cuts(W, 8, 13)) {
      if (R.chance(0.12)) { for (const [a, b] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) put(t, x + a, y + b, T.PILLAR); continue; }
      box(t, x, y, w, h, T.WALL); box(t, x + 1, y + 1, w - 2, h - 2);
      const split = w >= 11 && R.chance(0.6) ? x + R.int(4, w - 5) : 0; if (split) { box(t, split, y + 1, 1, h - 2, T.WALL); put(t, split, y + R.int(1, h - 2), T.DOOR); }
      for (let k = R.int(1, 2); k--;) { const sx = R.pick([...Array(w - 2).keys()].map(a => a + x + 1).filter(a => a !== split)), sy = R.int(y + 1, y + h - 2); R.chance(0.5) ? put(t, sx, R.chance(0.5) ? y : y + h - 1, T.DOOR) : put(t, R.chance(0.5) ? x : x + w - 1, sy, T.DOOR); }
      rooms.push({ x: x + 1, y: y + 1, w: (split || x + w - 1) - x - 1, h: h - 2, shape: 'rect' });
    }
    return { rooms };
  }

  // lakes: how many extra pools. doors: chance of a door in a gap. designed: no random vaults.
  DC.LAYOUTS = {
    rooms: { gen: (t, R) => ({ rooms: genRooms(t, R) }) },
    halls: { gen: (t, R) => ({ rooms: genHalls(t, R) }) },
    cave: { gen: (t, R) => ({ rooms: genCave(t, R) }), lakes: [3, 5], doors: 0.1 },
    mixed: { gen: (t, R) => { genCave(t, R, 1, 30); return { rooms: genRooms(t, R, { x: 32, y: 1, w: W - 34, h: H - 2 }) }; } },
    throne: { gen: (t, R) => { const extra = genThrone(t, R); return { rooms: extra.rooms, extra }; }, lakes: [1, 1], designed: true },
    maze: { gen: genMaze, lakes: [0, 1], doors: 0.12 },
    islands: { gen: genIslands, lakes: [0, 0], doors: 0 },
    ring: { gen: genRing, lakes: [0, 2], doors: 0.5 },
    greathall: { gen: genGreatHall, lakes: [0, 2], doors: 0.6 },
    river: { gen: genRiver, lakes: [0, 1], doors: 0.25 },
    forest: { gen: genForest, lakes: [2, 4], doors: 0 },
    shards: { gen: genShards, lakes: [0, 2], doors: 0.15 },
    blocks: { gen: genBlocks, lakes: [0, 1], doors: 0 },
  };
  Object.assign(DC.gen, { genRooms, genHalls, genCave, genForest, genIslands, genShards, box, put, linkAll, scatter });

  // The layout of a place. Walks the branch from its first floor, so neighbours never match, whatever was visited.
  DC.styleFor = (seed, place, plan) => {
    const [b, n] = DC.splitPlace(place), P = DC.PLACES[b]; let last = P.enteredFrom ? DC.styleFor(seed, P.enteredFrom(plan), plan) : null;
    for (let i = 1; i <= n; i++) {
      const at = `${b}:${i}`, fixed = P.style?.(i, plan) || (DC.isThrone(at) ? 'throne' : null);
      last = fixed || new DC.Rng(DC.hashSeed(seed, 'style', at)).pick(P.theme(i).gens.filter(g => g !== last));
    }
    return last;
  };
})();
