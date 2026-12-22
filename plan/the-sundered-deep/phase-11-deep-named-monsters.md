# Phase 11 — Named monsters of the Deep and the branches

**Depends on:** 01, 03, 04, 07, 08, 09, 10 · **Enables:** 12

## Goal
Complete the pool of 45: 7 for the Deep and 3 for each branch. A full run then meets 11–14. A run with three finished branches meets 10–13.

## Files touched
- `src/uniques.js`, `src/traits.js` — 25 new entries and 5 new traits.
- `src/game.js` — selection for the Deep and branches.
- `src/ui.js` — names in the overview screen.
- `assets/sprites/`, `src/sprites.js`, `test/game.test.mjs`.

## Steps
1. **New traits:** `mirror` (returns a share of spell damage), `phase` (walks through walls), `silence`, `burrow`, `charm` (turns allies).
2. **The Deep** (pick 2–3 of 7): The Lamplighter (`gaze`), Hesper Unborn (`phase`), The Cartographer (`callkin`, knows where you are), Two-Shadow Vey (`mirror`), Mother of Shards (`splitdeath`), **L** The Unlit Saint (`silence`), **L** Vorthas's Regret (`relentless`).
3. **Branches** (pick 1 of 3 for each branch in the run):
   - Hive: Brother Honeycomb (`heal`), The Split Drone (`splitdeath`), **L** Vesperine (`stalk`)
   - Rimeglass: Yrsa Coldhands (`knockback`), The Glass Hart (`mirror`), **L** The Thing in the Ice (`burrow`)
   - Temple: Captain Bilge (`rally`), Sister Undertow (`waterambush`), **L** The Bell Below (`silence`)
   - Clockwork: Tick-Tock Marten (`steal`), Unit Nine (`riposte`), **L** The Overwound (`relentless`, gets faster)
   - Bone Gardens: Digger Holm (`burrow`), Lady Ossia (`raise`), **L** The Choirmaster (`charm`)
   - Wildwood: Puck-of-the-Pins (`steal`), Greenteeth (`waterambush`), **L** The Hunt's Last Hound (`stalk`)
4. **Limits.** Deep ones use floors 11–14, at most one per floor. Branch ones use branch floors 1 or 2, and scale with the entrance by the phase 08 rule. Lethal ones follow the phase 04 rules, with at most 1 in the Deep part of a run, and a branch pick is lethal in at most 2 of its branches.
5. **Drops.** Each drops an item of quality 2 and has 2–4 lines of speech.
6. **Roles** (phase 04 stat table, named rows): Vey, Glass Hart, Vesperine, Marten, Puck, Last Hound fast; Lamplighter, Hesper, Honeycomb, Undertow, Unlit Saint, Bell Below, Ossia, Choirmaster caster; Mother of Shards, Yrsa, Digger Holm, Vorthas's Regret brute; Captain Bilge, Unit Nine, Thing in the Ice guard; the rest plain.
7. The pool now has 45: 4 original, 16 from phase 04 and 25 here. 13 of them are lethal.

## Build gate
`npm test`, `npm run balance:check`, and `npm run balance:deep` with 2–10% success.

## Test plan
- One arena test for each new trait. A `phase` monster never ends inside a wall when it dies, so its loot can be reached.
- 200 seeds: 11–14 named monsters in a full run, all 45 appear in some seed, and none appears in all.
- A phase 10 save keeps the named monsters it started with.

## Commit
`feat: complete the pool of 45 named monsters`

## Rollback
Revert the commit. Saves that hold a new named monster then fail to load, so revert only before release.
