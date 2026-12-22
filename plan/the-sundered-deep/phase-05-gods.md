# Phase 05 — Ten gods

**Depends on:** 01, 03, 04 · **Enables:** 06, 07, 12

## Goal
Add 6 gods and move all 10 to the three-step system: a passive, a small power and a large power, plus one like and one dislike.

## Files touched
- `src/gods.js` — new; god data and code, including the 4 that move out of `src/data.js` and `src/game.js`.
- `src/mutations.js` — new; the small mutation list.
- `src/game.js` — god hooks, mutation bonuses in `prop()`.
- `src/ui.js` — altar window, god panel, keys `v` (small power) and `V` (large power).
- `assets/sprites/`, `src/sprites.js` — one altar sprite for each god.
- `index.html`, `tools/load.mjs`, `tools/bot.mjs`, `test/game.test.mjs`.

## Steps
1. **Rules.** The small power needs 25 piety and costs 25, as now. The large power needs 70 and costs 50. Piety stays in the range 0–100. Offerings and changing gods work as now. There is no penance: a dislike only costs piety or stops its gain.
2. **Hooks.** `onKill`, `onHit`, `onHurt`, `onCast`, `onUse`, `onTurn`, `stats`, `small`, `large`.
3. **Current gods.** The passive and present power stay the same; the present power becomes the small power.

   | God | Large power | Like | Dislike |
   | --- | --- | --- | --- |
   | Kharos | Red Hour: for 10 turns each kill heals 10% of maximum health and gives a free turn | Kills below half health: double piety | A rest of over 50 turns: −2 |
   | Lumenna | Daybreak: full heal, holy damage in view, and one death prevented within 20 turns | Undead and demon kills: double piety | You raise the dead: −5 |
   | Nyx-Oth | The Long Silence: full mana; enemies in view cannot cast and are confused for 8 turns | Kills by spell: double piety | Heavy armour (encumbrance above 3): half piety |
   | Zimbel | Double or Nothing: three different good results of the die | Use of an unknown item: +4 | You carry over 300 gold: no piety |

4. **New gods.**

   | God | Passive | Small power | Large power | Like | Dislike |
   | --- | --- | --- | --- | --- | --- |
   | Vesk, the Quiet Knife | Stealth grows with piety | Vanish: unseen for 8 turns | Marked Hour: for 6 turns your hits count as stabs | Stab kills: double piety | An enemy notices you: −1 |
   | Oru-Mai, the Many Hands | Allies gain health and damage with piety | Call a warden beast for 40 turns | Muster: 4 strong allies for 40 turns, and all allies heal | Ally kills: double piety | An ally dies: −1 |
   | Ashael, the Twin Furnace | Fire, cold and lightning damage up to +20% | Sear and Shatter: fire and cold burst around you | Cataclysm: heavy elemental damage to all in view | Elemental kills: double piety | Weapon kills: half piety |
   | Brannoc, the Unmoved | AC grows with piety, up to +8 | Bulwark: half damage for 10 turns, but you cannot move | The Earth Stands: stun all within 3 tiles and return melee damage for 10 turns | A blow blocked or fully absorbed: +0.5 | You step away from an adjacent enemy: −1 |
   | Isfara, the Long Sight | Ranged accuracy, and +2 range | Volley: shoot every enemy in view | Perfect Hour: for 10 turns shots pierce and take half the time | Kills from 4 or more tiles: double piety | Melee kills: no piety |
   | Quillith, the Unfinished | A lasting mutation at 30, 60 and 90 piety | Reshape: one strong mutation for 30 turns | Rebirth: change all mutations and heal fully | First kill of each species: +3 | No new species in 500 turns: −1 |

5. **Numbers.** Passives grow in a straight line and reach these values at 100 piety: Vesk +10 stealth; Oru-Mai +50% ally health and damage; Ashael +20% elemental damage; Brannoc +8 AC; Isfara +6 accuracy (the +2 range is always on). Powers, with L = character level: Daybreak 2d(10 + 2L) holy; Sear and Shatter 3d(4 + L/2) within 2 tiles, half fire and half cold; Cataclysm 5d(6 + L/2) to all in view; Marked Hour uses the normal stab multiplier; Volley is one normal shot at each target; The Earth Stands stuns for 3 turns and returns 50% of melee damage. The warden beast has hit dice L/2 + 2. Muster calls four with hit dice L/2.
6. **Mutations.** They act through `prop()` and a few hooks. Leaving Quillith removes the mutations she gave.

   | Mutation | Effect | Cost |
   | --- | --- | --- |
   | Claws | +4 unarmed damage and +2 slaying | none |
   | Scales | +4 AC | none |
   | Third eye | Sleeping and hidden monsters within 8 tiles are shown | none |
   | Gills | Shallow water does not slow you; +2 EV in water | none |
   | Wings | +4 EV | −2 AC |
   | Fire blood | +1 fire resistance | −1 cold resistance |
   | Cold blood | +1 cold resistance | −1 fire resistance |
   | Venom glands | Melee hits poison (25%) | none |
   | Long legs | Moves take 10% less time | −3 stealth |
   | Thick skull | Immune to confusion | −2 Int |
   | Many hearts | +20 health | −4 mana |
   | Camouflage | +5 stealth | none |
   | Horns | 25% chance of a headbutt after a melee attack | none |
   | Regrowth | +3 regeneration | none |

   No mutation lets the player cross deep liquid. "One strong mutation" from Reshape doubles the effect and ignores the cost.
7. **Altars.** Keep the current altar rate. A run offers a random order of gods without a repeat until all have appeared.
8. **Bot.** It uses small powers under today's rules, and a large power when health is below 40% or Vorthas, the Eclipse or a rune guardian is in view.

## Build gate
`npm test` and `npm run balance:check`

## Test plan
- For each god: worship, both powers, the like and the dislike work in an arena.
- Every background has a god whose passive helps its main skill; a table in the test lists the pairs.
- Loading a save made before this phase keeps the god and the piety.
- In the browser: read an altar, join, and use `v` and `V`.

## Commit
`feat: six new gods and a three-step god system`

## Rollback
Revert the commit. A save that follows a new god then fails to load, so revert only before release.
