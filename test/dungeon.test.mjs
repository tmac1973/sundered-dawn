import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import '../tools/load.mjs';
const DC = globalThis.DC, { T, W, H } = DC;

test('every floor of 60 seeds is connected, sealed and has far-apart stairs', () => {
  for (let seed = 1; seed <= 60; seed++) for (let d = 1; d <= 10; d++) {
    const l = DC.generate(seed, `main:${d}`), at = `seed ${seed} floor ${d}`;
    const up = l.exits.find(e => e.dir === 'up').at, down = l.exits.find(e => e.dir === 'down')?.at;
    const dist = DC.flood(l.t, up % W, (up / W) | 0);
    l.t.forEach((v, i) => {
      const x = i % W, y = (i / W) | 0;
      if (DC.walkable(v)) assert.ok(dist[i] >= 0, `${at}: unreachable tile ${x},${y}`);
      if (!DC.inside(x, y)) assert.equal(v, T.WALL, `${at}: open border`);
    });
    if (d < 10) assert.ok(dist[down] >= 15, `${at}: stairs too close`);
    else { assert.equal(down, undefined); assert.ok(dist[DC.idx(...l.extra.orb)] >= 10, `${at}: orb`); }
  }
});

test('1,000 floors of each layout are joined up and closed at the border', async () => {
  const ids = Object.keys(DC.LAYOUTS).filter(k => !DC.LAYOUTS[k].designed), n = Math.max(1, Math.min(6, availableParallelism() >> 1));
  const bad = await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(new URL('./layout-worker.mjs', import.meta.url), { workerData: ids.filter((_, i) => i % n === k) }); w.on('message', ok); w.on('error', no);
  })));
  assert.deepEqual(bad.flat(), []);
});

test('neighbouring floors differ in layout, and every layout and vault turns up', () => {
  const styles = new Set(), vaults = new Set(), own = new Set(DC.BRANCHES.flatMap(b => [1, 2, 3].map(n => DC.PLACES[b].style(n)))), main = new Set(DC.THEMES.flatMap(t => t.gens)); // branches.test.mjs covers the layouts and vaults of branches
  for (let seed = 1; seed <= 200; seed++) { let last = null; for (let d = 1; d <= 15; d++) { const l = DC.generate(seed, `main:${d}`, { finale: 'deep' }); assert.notEqual(l.style, last, `seed ${seed} floor ${d}`); last = l.style; styles.add(l.style); for (const v of l.vaults) vaults.add(v.id); } }
  assert.deepEqual([...Object.keys(DC.LAYOUTS)].filter(k => !styles.has(k) && (!own.has(k) || main.has(k))), []);
  assert.deepEqual(DC.VAULTS.filter(v => v.danger[0] <= 15 && !DC.BRANCHES.includes(v.places[0]) && !vaults.has(v.id)).map(v => v.id), []);
});

test('same seed gives the same level, different seeds differ', () => {
  assert.deepEqual(DC.generate(7, 'main:3').t, DC.generate(7, 'main:3').t);
  assert.notDeepEqual(DC.generate(7, 'main:3').t, DC.generate(8, 'main:3').t);
});

test('walls block sight and open rooms do not', () => {
  const t = new Array(W * H).fill(T.FLOOR);
  for (let y = 0; y < H; y++) t[DC.idx(20, y)] = T.WALL;
  const v = DC.fov(t, 15, 15, 8);
  assert.equal(v[DC.idx(19, 15)], 1);
  assert.equal(v[DC.idx(20, 15)], 1);
  assert.equal(v[DC.idx(21, 15)], 0);
});
