// Layouts that belong to the branches, the rune floors, and the rules for ice. See layouts.js for the shared ones.
(() => {
  const DC = globalThis.DC, { T, W, H, DIRS, idx, walkable } = DC, { carveRoom, centre, corridor, genRooms, put, linkAll } = DC.gen;
  const CX = W >> 1;

  // ---- ice ----
  // Where one step ends. On ice you keep going the same way until something stops you.
  DC.slideEnd = (t, i, dx, dy, block) => {
    let n = i + dx + dy * W; if (!walkable(t[n])) return -1;
    while (t[n] === T.ICE) { const m = n + dx + dy * W; if (!walkable(t[m]) || block?.(m)) break; n = m; }
    return n;
  };
  // True if real slides lead from start to every tile without ice, and back again from wherever they end.
  // Every ice tile also needs a place to stop beside it, so nothing that stands on ice is out of a sword's reach.
  const ends = new Int16Array(W * H * 8), stamp = new Int32Array(W * H), homes = new Int32Array(W * H), queue = new Int16Array(W * H); let mark = 0;
  DC.slideOk = (t, start) => {
    const m = ++mark; let n = 1; queue[0] = start; stamp[start] = m;
    for (let h = 0; h < n; h++) { const c = queue[h]; for (let k = 0; k < 8; k++) { const e = DC.slideEnd(t, c, DIRS[k][0], DIRS[k][1]); ends[c * 8 + k] = e; if (e >= 0 && stamp[e] !== m) { stamp[e] = m; queue[n++] = e; } } }
    const d = DC.flood(t, start % W, (start / W) | 0);
    for (let i = 0; i < t.length; i++) if (d[i] >= 0 && walkable(t[i]) && stamp[i] !== m && !(t[i] === T.ICE && DIRS.some(([a, b]) => stamp[i + a + b * W] === m))) return false;
    // Everyone who can get somewhere can get home: spread "leads home" backwards until nothing changes.
    homes[start] = m; let left = n - 1;
    for (let moved = true; moved && left;) { moved = false; for (let h = 0; h < n; h++) { const c = queue[h]; if (homes[c] === m) continue; for (let k = 0; k < 8; k++) { const e = ends[c * 8 + k]; if (e >= 0 && homes[e] === m) { homes[c] = m; left--; moved = true; break; } } } }
    return !left;
  };
  // Never on or beside a way in or out, a door, an altar or a chest.
  const DRY = new Set([T.DOOR, T.OPEN, T.DOWN, T.UP, T.GATE, T.RUNEDOOR, T.BRANCH, T.ALTAR, T.CHEST]);
  DC.mayIce = (t, i, door) => t[i] === T.FLOOR && DIRS.every(([a, b]) => { const n = i + a + b * W; return !DRY.has(t[n]) && n !== door; });
  DC.freeze = (t, cells, start, door) => {
    const old = cells.filter(i => DC.mayIce(t, i, door)); if (!old.length) return [];
    for (const i of old) t[i] = T.ICE; if (DC.slideOk(t, start)) return old; for (const i of old) t[i] = T.FLOOR; return [];
  };
  DC.icePatches = (t, R, { up, keep, extra }) => {
    const h = extra.door && extra.hall; if (h) { keep = new Set(keep); for (let y = h.y - 1; y <= h.y + h.h; y++) for (let x = h.x - 1; x <= h.x + h.w; x++) keep.add(idx(x, y)); } // never in the rune chamber
    const free = []; t.forEach((v, i) => { if (v === T.FLOOR && !keep.has(i)) free.push(i); });
    for (let n = R.int(9, 13); n-- && free.length;) {
      const c = R.pick(free), rx = R.int(2, 5), ry = R.int(2, 4), x0 = c % W, y0 = (c / W) | 0, cells = [];
      for (let y = y0 - ry; y <= y0 + ry; y++) for (let x = x0 - rx; x <= x0 + rx; x++) if (DC.inside(x, y) && ((x - x0) / rx) ** 2 + ((y - y0) / ry) ** 2 <= 1.1 && !keep.has(idx(x, y)) && !DIRS.some(([a, b]) => keep.has(idx(x + a, y + b)))) cells.push(idx(x, y));
      // Wide sheets keep a few dry spots. If the way through still breaks, try again with more of them.
      for (const dry of [0.1, 0.18, 0.3]) if (DC.freeze(t, cells.filter(() => !R.chance(dry)), up, extra.door).length) break;
    }
    return true;
  };

  // ---- rune floors: a way in, an arena for the guardian, and a sealed chamber behind it ----
  function runeFloor(t, R, { shape = 'oval', lower, w = [26, 32], h = [13, 15] }) {
    const hall = { x: CX - 3, y: 2, w: 7, h: 3 }, aw = R.int(...w), arena = { x: CX - (aw >> 1), y: 6, w: aw, h: R.int(...h), shape };
    carveRoom(t, arena, R); for (let y = 6; y < 9; y++) for (let x = CX - 2; x <= CX + 2; x++) put(t, x, y, T.FLOOR);
    const rooms = lower ? lower(t, R) : genRooms(t, R, { x: 2, y: arena.y + arena.h + 3, w: W - 4, h: H - arena.y - arena.h - 5 }, 90);
    const near = rooms.slice().sort((a, b) => Math.abs(centre(a)[0] - CX) - Math.abs(centre(b)[0] - CX)), foot = arena.y + arena.h - 1;
    corridor(t, R, centre(near[0]), [CX, foot]); if (near[1]) corridor(t, R, centre(near[1]), [CX + R.pick([-5, 5]), foot - 2]);
    const start = rooms.reduce((a, b) => (Math.abs(centre(b)[0] - CX) + centre(b)[1] > Math.abs(centre(a)[0] - CX) + centre(a)[1] ? b : a));
    return { rooms, extra: { startRoom: start, hall, door: idx(CX, 5), boss: [CX, 10], rune: [CX, 3], arena } };
  }
  const seal = (t, R, { hall, door }) => { DC.sealRoom(t, hall, door, T.SEALED); if (!walkable(t[door + W])) t[door + W] = T.FLOOR; };
  const RUNE = { lakes: [0, 0], doors: 0, designed: true, seal };
  DC.gen.runeFloor = runeFloor; DC.gen.RUNE = RUNE;

  // ---- the Weeping Hive ----
  const cell = (t, x, y) => { for (let dy = -3; dy <= 3; dy++) { const half = [4, 4, 3, 2][Math.abs(dy)]; for (let dx = -half; dx <= half; dx++) put(t, x + dx, y + dy, T.FLOOR); } };
  function cells(t, R, y0 = 5, p = 0.84) {
    const pts = []; let row = R.int(0, 1);
    for (let y = y0; y <= H - 5; y += 8, row++) for (let x = 6 + (row % 2) * 5; x < W - 5; x += 10) if (R.chance(p)) pts.push([x, y]);
    for (const [x, y] of pts) cell(t, x, y);
    linkAll(pts, (a, b) => corridor(t, R, a, b), R, 6);
    return pts.map(([x, y]) => ({ x: x - 1, y: y - 1, w: 3, h: 3, shape: 'rect' }));
  }
  DC.LAYOUTS.cells = { gen: (t, R) => { cells(t, R); return { rooms: [] }; }, lakes: [0, 0], doors: 0 };
  DC.LAYOUTS.hiverune = { ...RUNE, gen: (t, R) => {
    const l = runeFloor(t, R, { lower: () => cells(t, R, 26, 0.9) }), { arena } = l.extra, x = R.int(8, 10);
    l.rooms = []; l.extra.put = [[CX - x, 11], [CX + x, 11], [CX + R.pick([-6, 6]), arena.y + arena.h - 4]].map(c => ['queensac', c]);
    return l;
  } };

  // ---- the Rimeglass Deep ----
  DC.LAYOUTS.icecave = { gen: (t, R, c) => DC.LAYOUTS.cave.gen(t, R, c), lakes: [0, 2], doors: 0 };
  DC.LAYOUTS.rimerune = { ...RUNE, gen: (t, R) => {
    const l = runeFloor(t, R, { shape: 'oval', w: [30, 36] }); // broken columns give a slide somewhere to stop
    for (let k = R.int(5, 8); k--;) { const x = R.int(4, 13) * R.pick([-1, 1]), y = R.int(9, 17); if (t[idx(CX + x, y)] === T.FLOOR) DC.gen.tryPlace(t, [idx(CX + x, y)], T.PILLAR); }
    return l;
  } };
})();
