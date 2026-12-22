// Builds many floors of the branches it is given and reports every broken one. Used by branches.test.mjs.
import { parentPort, workerData } from 'node:worker_threads';
import '../tools/load.mjs';
const DC = globalThis.DC, { T, W } = DC, bad = [];
for (const [place, a, b] of workerData) for (let seed = a; seed < b; seed++) {
  const id = place.split(':')[0], plan = { finale: 'deep', branches: [{ id, from: 11 + (seed % 4) }] }, l = DC.generate(seed, place, plan), up = l.exits[0].at, note = s => bad.push(`${place} ${seed}: ${s}`), goals = l.exits.map(e => e.at);
  const h = l.extra.door && l.extra.hall, inside = i => h && i % W >= h.x && i % W < h.x + h.w && ((i / W) | 0) >= h.y && ((i / W) | 0) < h.y + h.h;
  if (h) {
    const d = DC.flood(l.t, up % W, (up / W) | 0, true); if (d.some((v, i) => v >= 0 && inside(i))) note('chamber open');
    l.t[l.extra.door] = T.OPEN; goals.push(DC.idx(...l.extra.boss), DC.idx(...l.extra.rune), l.extra.door);
  }
  const d = DC.flood(l.t, up % W, (up / W) | 0); if (l.t.some((v, i) => DC.walkable(v) && d[i] < 0)) note('cut off');
  if (!h && d[l.exits[1].at] < 15) note('stairs too close');
  if (id === 'temple') { const hi = l.t.map(v => (v === T.SHALLOW ? T.WATER : v)), e = DC.flood(hi, up % W, (up / W) | 0); if (l.exits.some(x => e[x.at] < 0)) note('stairs cut off at high tide'); if (h && e[l.extra.rune[0] + l.extra.rune[1] * W] < 0) note('rune cut off at high tide'); if (h && l.t[DC.idx(...l.extra.boss)] !== T.SHALLOW) note('guardian on dry stone'); }
  if (l.t.some((v, i) => v === T.ICE && inside(i))) note('ice in the rune chamber');
  if (l.t.includes(T.ICE)) {
    if (!DC.slideOk(l.t, up)) note('ice trap'); l.t.forEach((v, i) => { if (v === T.ICE && DC.DIRS.some(([x, y]) => [T.DOOR, T.OPEN, T.UP, T.DOWN, T.BRANCH].includes(l.t[i + x + y * W]))) note('ice by an exit'); });
    // Search over real slides: to every goal, and back again.
    const reach = s => { const seen = new Set([s]), q = [s]; for (const c of q) for (const [x, y] of DC.DIRS) { const n = DC.slideEnd(l.t, c, x, y); if (n >= 0 && !seen.has(n)) { seen.add(n); q.push(n); } } return seen; };
    const out = reach(up); for (const x of goals) { if (l.t[x] === T.ICE) {  if (!DC.DIRS.some(([a, b]) => out.has(x + a + b * W))) note('goal on ice cut off'); } else if (!out.has(x) || !reach(x).has(up)) note('goal out of reach'); }
  }
}
parentPort.postMessage(bad);
