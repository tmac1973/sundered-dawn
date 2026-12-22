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

  // ---- the Sunken Temple ----
  // Every shallow tile here is tidal. The dry stone alone must still join every way in and out.
  DC.tideOk = (t, up, goals) => { const h = t.map(v => (v === T.SHALLOW ? T.WATER : v)), d = DC.flood(h, up % W, (up / W) | 0); return goals.every(i => i == null || i < 0 || d[i] >= 0); };
  DC.temple = (t, R, { up, down, extra }) => DC.tideOk(t, up, [down, extra.door && extra.door + W, ...t.map((v, i) => (v === T.BRANCH ? i : -1))]);
  // Halls in three rows. Walkways cross them, over water that is deep in the middle and tidal elsewhere.
  DC.LAYOUTS.causeway = { lakes: [0, 0], doors: 0.2, gen: (t, R) => {
    const rooms = [], mids = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      if ((r !== 1 || c !== 1) && R.chance(0.12)) continue;
      const w = R.int(12, 16), h = R.int(8, 10), x = 2 + c * 19 + R.int(0, 17 - w), y = 2 + r * 12 + R.int(0, 11 - h), cx = x + (w >> 1), cy = y + (h >> 1), wet = R.chance(0.68);
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) {
        const walk = Math.abs(a - cx) < 1 || Math.abs(b - cy) < 1 || a === cx + 1 || b === cy + 1, rim = a === x || b === y || a === x + w - 1 || b === y + h - 1;
        put(t, a, b, !wet || walk ? T.FLOOR : rim || R.chance(0.45) ? T.SHALLOW : T.WATER);
      }
      if (!wet) { rooms.push({ x, y, w, h, shape: 'rect' }); for (const [a, b] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) put(t, x + a, y + b, T.PILLAR); }
      mids.push([cx, cy]);
    }
    linkAll(mids, (a, b) => corridor(t, R, a, b, R.chance(0.4)), R, 3);
    return { rooms: [] };
  } };
  DC.LAYOUTS.templerune = { ...RUNE, gen: (t, R) => {
    const l = runeFloor(t, R, { shape: 'rect', w: [28, 32], h: [14, 15] }), a = l.extra.arena, x1 = CX - R.int(6, 8), x2 = CX + R.int(6, 8), dry = (x, y) => y < 8 || y > a.y + a.h - 3 || Math.abs(x - x1) < 1.5 && x <= x1 + 1 || Math.abs(x - x2) < 1.5 && x >= x2 - 1;
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) if (t[idx(x, y)] === T.FLOOR && !dry(x, y)) put(t, x, y, T.SHALLOW);
    for (let k = R.int(3, 5); k--;) { const x = CX + R.int(9, 12) * R.pick([-1, 1]), y = R.int(10, a.y + a.h - 5); for (const [p, q] of [[0, 0], [1, 0], [0, 1]]) if (t[idx(x + p, y + q)] === T.SHALLOW) put(t, x + p, y + q, T.WATER); }
    return l;
  } };

  // ---- the Clockwork Vault ----
  // One quarter is drawn, and mirrored twice.
  DC.LAYOUTS.gearworks = { lakes: [0, 0], doors: 0, gen: (t, R) => {
    const q = [], room = (x, y, w, h) => { const r = { x, y, w, h, shape: 'rect' }; for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) put(t, a, b, T.FLOOR); q.push(r); return r; };
    const hall = (x1, y1, x2, y2) => { for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) put(t, x, y1, T.FLOOR); for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) put(t, x2, y, T.FLOOR); };
    const a = room(R.int(2, 3), R.int(2, 3), R.int(8, 10), R.int(5, 6)), b = room(R.int(15, 17), R.int(2, 3), R.int(7, 9), R.int(4, 6)), c = room(R.int(2, 4), R.int(12, 13), R.int(7, 9), R.int(5, 7));
    const [ax, ay] = centre(a), [bx, by] = centre(b), [cx, cy] = centre(c); hall(ax, ay, bx, by); hall(ax, ay, ax, cy); hall(bx, by, 29, by); hall(cx, cy, cx, 19); hall(cx, cy, 24, cy); hall(bx, by, bx, 19); hall(bx, 19, 29, 19);
    for (const r of [a, b, c]) if (r.w > 7 && r.h > 4) for (const [x, y] of [[1, 1], [r.w - 2, r.h - 2], [r.w - 2, 1], [1, r.h - 2]]) put(t, r.x + x, r.y + y, T.PILLAR);
    // Doors where a hall leaves a room.
    for (const r of [a, b, c]) for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) { const i = idx(x, y); if ((x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h) && t[i] === T.FLOOR && ((t[i - 1] === T.WALL && t[i + 1] === T.WALL) || (t[i - W] === T.WALL && t[i + W] === T.WALL)) && R.chance(0.7)) t[i] = T.DOOR; }
    // The great gear in the middle: a round hall with teeth, and a hub.
    for (let y = 11; y < 20; y++) for (let x = 20; x < 30; x++) { const d = Math.hypot(x - 29.5, (y - 19.5) * 1.15); if (d < 9) put(t, x, y, d < 2 ? T.PILLAR : d > 7 && (x + y) % 3 === 0 ? T.PILLAR : T.FLOOR); }
    for (let y = 1; y < 20; y++) for (let x = 1; x < 30; x++) { const v = t[idx(x, y)]; put(t, W - 1 - x, y, v); put(t, x, H - 1 - y, v); put(t, W - 1 - x, H - 1 - y, v); }
    return { rooms: [] };
  } };
  DC.LAYOUTS.clockrune = { ...RUNE, doors: 0.5, gen: (t, R) => {
    const l = runeFloor(t, R, { shape: 'rect', w: [26, 30], h: [13, 15] }), a = l.extra.arena, s = R.int(4, 5);
    for (let y = a.y + 3; y < a.y + a.h - 2; y += s) for (let k = 1; k * s < a.w / 2 - 1; k++) for (const x of [CX - k * s, CX + k * s]) if (k % 2 === (((y - a.y) / s) | 0) % 2) put(t, x, y, T.PILLAR);
    return l;
  } };

  // ---- the Bone Gardens ----
  // Stepped plots in bands, with a hedge round each. Paths break through the hedges.
  DC.LAYOUTS.terraces = { lakes: [0, 1], doors: 0, gen: (t, R) => {
    const rooms = []; let y = 2;
    for (let band = 0; y < H - 6; band++) {
      const h = Math.min(R.int(5, 7), H - 2 - y); let x = 2 + (band % 3) * 2;
      while (x < W - 8) { const w = Math.min(R.int(8, 13), W - 2 - x), cut = R.int(0, 2); for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { const c = Math.min(a - x, x + w - 1 - a) + Math.min(b - y, y + h - 1 - b); if (c >= cut) put(t, a, b, T.FLOOR); } rooms.push({ x, y, w, h, shape: 'rect' }); if (R.chance(0.35)) for (const a of [x + 2, x + w - 3]) put(t, a, y + (h >> 1), T.PILLAR); x += w + 1; }
      y += h + 1;
    }
    linkAll(rooms.map(centre), (a, b) => corridor(t, R, a, b, R.chance(0.5)), R, 14);
    return { rooms: [] };
  } };
  DC.LAYOUTS.gardenrune = { ...RUNE, gen: (t, R) => {
    const l = runeFloor(t, R, { shape: 'rect', w: [28, 32], h: [14, 15] }), a = l.extra.arena;
    for (const s of [-1, 1]) for (const x of [6, 10, 13]) if (x < a.w / 2 - 1) for (let y = a.y + 3; y < a.y + a.h - 2; y += R.int(4, 5)) put(t, CX + s * x, y, T.PILLAR); // clipped bone trees
    return l;
  } };

  // ---- the Fae Wildwood ----
  // Thickets, glades, and brooks with fords. Nothing here is straight.
  DC.LAYOUTS.wildwood = { lakes: [0, 1], doors: 0, gen: (t, R) => {
    const w = Array.from({ length: 9 }, () => R.next() * 6), glades = DC.gen.scatter(R, R.int(6, 8), 11).map(p => [...p, R.int(4, 6)]);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y); if (edge < 2.4 + 1.8 * Math.sin(x * 0.4 + w[0]) * Math.sin(y * 0.45 + w[1])) continue;
      const v = Math.sin(x * 0.42 + w[2]) + Math.sin(y * 0.6 + w[3]) + Math.sin((x - y) * 0.33 + w[4]), glade = glades.some(([a, b, r]) => Math.hypot(a - x, (b - y) * 1.2) < r);
      put(t, x, y, glade ? T.FLOOR : v > 1.25 && R.chance(0.85) ? T.PILLAR : R.chance(0.07) ? T.PILLAR : T.FLOOR);
    }
    for (let n = R.int(1, 2), k = 0; k < n; k++) {
      const wide = k === 0, at = wide ? R.int(12, 27) : R.int(16, 43), amp = R.int(3, 5), ford = R.int(7, 10);
      for (let s = 2; s < (wide ? W : H) - 2; s++) { const m = Math.round(at + amp * Math.sin(s * 0.22 + w[5 + k]) + 1.5 * Math.sin(s * 0.6 + w[7 + k])); for (let q = 0; q < 2; q++) { const x = wide ? s : m + q, y = wide ? m + q : s; if (x > 2 && y > 2 && x < W - 3 && y < H - 3 && t[idx(x, y)] !== T.WALL) put(t, x, y, s % ford < 3 ? T.SHALLOW : T.WATER); } }
    }
    return { rooms: [] };
  } };
  DC.LAYOUTS.faerune = { ...RUNE, gen: (t, R) => {
    const l = runeFloor(t, R, { shape: 'oval', w: [30, 34], h: [14, 16] }), a = l.extra.arena;
    for (let n = R.int(9, 13); n--;) { const x = R.int(a.x + 2, a.x + a.w - 3), y = R.int(9, a.y + a.h - 3), i = idx(x, y); if (Math.abs(x - CX) > 3 && DIRS.every(([p, q]) => t[i + p + q * W] === T.FLOOR)) put(t, x, y, T.PILLAR); }
    return l;
  } };
})();
