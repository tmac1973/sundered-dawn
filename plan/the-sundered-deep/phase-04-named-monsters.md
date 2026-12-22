# Phase 04 — Monster traits and the first named monsters

**Depends on:** 01, 03 · **Enables:** 05, 06, 07, 08, 09, 10, 11, 12

## Goal
Add a reusable set of monster traits, then use it for 16 new named monsters on floors 1–10. With the current 4, that part of the pool holds 20. A run meets 5–7 of them.

## Files touched
- `src/uniques.js` — new; all named monsters, including the 4 that move out of `src/data.js`.
- `src/traits.js` — new; trait code as hooks.
- `src/game.js` — hook calls, boss code moved behind hooks, warnings, speech.
- `src/ui.js` — "Deadly" tag in the foe list and in the look text.
- `assets/sprites/`, `src/sprites.js` — 16 new sprites.
- `index.html`, `tools/load.mjs`, `test/game.test.mjs`.

## Steps
1. **Hooks.** `DC.TRAITS[id] = { onSee, onTurn, onHit, onHurt, onDeath }`; each is optional. A monster lists its traits with parameters. `act`, `monHit`, `hurt`, `slay` and `look` call the hooks.
2. **Bosses.** Move the Vorthas code (`actLich`, phylacteries, speech) into a trait `lichking`. Replace checks for `m.k === 'lich'` with hooks. His behaviour does not change.
3. **Traits in this phase:** `steal`, `callkin`, `riposte`, `raise`, `knockback`, `rally`, `splitdeath`, `firebomb`, `waterambush`, `gaze`, `stalk` (follows on stairs), `disguise`, `heal`, `web`, `relentless` (slow, never loses track).
4. **New named monsters** (floor range, trait; **L** = lethal):
   - Pip Quickfinger (1–3, `steal`), Old Snagtooth (1–2, `callkin` rats), Brother Candle (2–4, `heal`), Sable the Duellist (3–5, `riposte`)
   - Marrow-Anne (4–6, `raise`), The Twice-Born Moth (4–6, `splitdeath`), Kettle (5–7, `firebomb`), The Drowned Bride (5–6, `waterambush`)
   - Widow Harrow (5–7, `web`), Captain Ruska (5–8, `rally`), Cobb the Patient (7–9, `disguise`)
   - **L** The Slow Hunger (2–5, `relentless`), **L** The Toll-Keeper (3–6, `knockback`), **L** The Pale Huntsman (3–7, `stalk` with a bow), **L** Nine-Eyed Osk (6–8, `gaze`), **L** Sir Aldous the Late (6–8, `riposte` and draining)
5. **Lethal** means a hit-dice value at least 4 above the danger of the floor. When one comes into view, print a red warning that names the threat, stop auto-explore, and show the "Deadly" tag. Lethal monsters start asleep or wandering, never hunting, and never within 14 steps of the arrival stairs.
6. **Selection.** At game start, pick 5–7 of the 20 without repeats, each on a floor in its range, at most one per floor. At most 2 may be lethal. Store the result in `g.plan.uniques`, for new games only. A save with `uniques: null` keeps the old placement. The Drowned Bride appears only on the crypt floors 5–6, and her floor always gets at least one lake.
7. **Safety of goods.** `steal` takes gold, potions and scrolls only, and the thief drops them on death. When a monster dies on liquid or a blocked tile, its drops go to the nearest dry tile the player can reach.
8. **Speech.** Each has 2–4 lines: on sight, on low health and on death.
9. **Drops.** Each drops one item of quality 2, as named monsters do now.
10. **Stat table.** Every new monster in this and later phases uses this table, unless its entry gives its own numbers. D is the danger of the floor where it is placed. These are base values; the game's existing health and damage scaling then applies.

    | Kind | Hit dice | Health | AC | EV | Damage |
    | --- | --- | --- | --- | --- | --- |
    | Normal (danger 11 and above) | D | 6.5 × D | 4 + D/2 | 11 | 10 + D |
    | Named, fair | D + 2 | 7.5 × hit dice | 3 + hit dice/2 | 11 | 4 + 1.6 × hit dice |
    | Named, lethal | D + 4 | 9 × hit dice | 4 + hit dice/2 | 11 | 6 + 1.8 × hit dice |

    Roles change these values. *Swarm*: health × 0.4, damage × 0.6. *Fast*: health × 0.7, damage × 0.8, speed 130, EV +3. *Brute*: health × 1.5, damage × 1.3, EV −4, speed 90. *Caster* (also healers and ranged): health × 0.7, melee damage × 0.5. *Guard*: AC +5, speed 90. Each phase lists the roles; a monster without a role is plain.
    Roles here: Pip, Sable, the Moth, the Huntsman fast; Snagtooth plain; Candle, Marrow-Anne, Kettle, Osk caster; the Slow Hunger brute at speed 60; the Toll-Keeper brute; Cobb and Aldous guard.
11. **Bot.** Teach it to leave by the stairs or use an escape item when a "Deadly" monster is in view.

## Build gate
`npm test` and `npm run balance:check`

## Test plan
- One arena test for each trait.
- 200 seeds: 5–7 named monsters on floors 1–10, never two on one floor, each of the 20 appears in some seed, and none appears in all of them.
- The Vorthas tests still pass without changes to their expectations.
- In the browser: meet one lethal monster, see the warning, and escape.

## Commit
`feat: monster traits and sixteen named monsters for floors 1-10`

## Rollback
Revert the commit. Saves that hold a new named monster then fail to load, so revert only before release.
