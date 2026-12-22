// Builds 1,000 floors of each layout it is given and reports every broken one. Used by dungeon.test.mjs.
import { parentPort, workerData } from 'node:worker_threads';
import '../tools/load.mjs';
const DC = globalThis.DC, { T, W } = DC, bad = [];
for (const id of workerData) {
  DC.styleFor = () => id;
  for (let seed = 0; seed < 1000; seed++) {
    const l = DC.generate(seed, `main:${1 + (seed % 9)}`, {}), up = l.exits[0].at, d = DC.flood(l.t, up % W, (up / W) | 0), at = `${id} ${seed}`;
    if (!(d[l.exits[1].at] >= 15)) bad.push(`${at}: stairs too close`);
    for (let i = 0; i < l.t.length; i++) { if (DC.walkable(l.t[i]) && d[i] < 0) { bad.push(`${at}: cut off`); break; } if (!DC.inside(i % W, (i / W) | 0) && l.t[i] !== T.WALL) { bad.push(`${at}: open border`); break; } }
  }
}
parentPort.postMessage(bad);
