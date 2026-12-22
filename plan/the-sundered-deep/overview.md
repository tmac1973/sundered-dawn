# The Sundered Deep — Project Overview

## Problem

Sundered Dawn ends on floor 10. Every run follows the same line: ten floors, five themes in a fixed order, the same four named monsters, and Vorthas at the bottom. Floors come from four layout types, so they start to look alike. After a few runs a player has seen everything.

Characters also stop growing. Gear and spells top out near floor 8, four gods leave several playstyles without a patron, and nothing asks the player to choose a route.

## Goals

- **A second half.** Vorthas drops a key. It opens a sealed door on floor 10, which leads to main floors 11–15, the Sundered Deep.
- **Branches.** Six themed branches of 3 floors each. Every run contains 4 of them, with one entrance on each of floors 11–14. Each branch ends in a rune.
- **A new ending.** The Orb moves to floor 15, behind a door that needs any 3 runes. The player beats a final boss, takes the Orb, and escapes up to the door on floor 10.
- **Varied floors.** About 8 new layout types and about 30 hand-made vaults, used in all parts of the dungeon, including floors 1–10. The designed floors (10, 15 and the rune floors) keep their own layout and take no random vaults.
- **Named monsters.** A pool of 45 (the current 4 plus 41 new). A full run meets about 12.
- **Gods.** 10 gods (the current 4 plus 6 new) on a deeper three-step system.
- **Growth.** A top gear tier, a fifth tier for every spell school, two new schools, new weapon types, amulets, and artifacts that only certain branches hold.
- **A playable game after every phase.** No phase leaves the game broken or impossible to win.

## Non-goals

- Sound. The sound revamp is a separate, later project.
- Redrawing the existing sprites.
- New races.
- Hunger, a town, shops, or multiplayer.
- Whole-floor events such as floods, markets or monster wars.
- Strict god conduct with penances or divine revenge.
- A difficulty setting.
- Mobile or touch controls.

## Users & primary flow

One player, in a desktop browser, with permanent death.

1. The player descends floors 1–10. The themes are the same as today, but the layouts, vaults and named monsters differ from run to run.
2. Vorthas dies and drops the **Jailer's Key**. He was not the master of the dungeon: he kept the door shut. The Orb is not here.
3. The key opens the sealed door on floor 10. The player enters the Sundered Deep.
4. Each of floors 11–14 holds the stairs down and one branch entrance. The player decides which branches to enter, and when.
5. Each branch has two themed floors, then a rune floor with a designed layout and a guardian. The player needs 3 runes. A fourth gives score.
6. On floor 15 the rune door opens. The player fights **the Eclipse**, the thing that broke the dawn.
7. The player takes the Orb. The Deep starts to collapse, and hunters appear. The player climbs from floor 15 to the door on floor 10 and wins there.

### The six branches

Floor danger depends on the entrance: a branch entered from floor 11 is easier than the same branch entered from floor 14.

| Branch | Character | Main danger |
| --- | --- | --- |
| The Weeping Hive | Waxy cells and tunnels, swarms | Poison |
| The Rimeglass Deep | Frozen caverns, ice you slide on | Cold and slowing |
| The Sunken Temple | Flooded halls and causeways | Ambush from the water |
| The Clockwork Vault | Exact geometry, constructs | Traps and heavy armour |
| The Bone Gardens | Ossuary terraces and graves | Undead and draining |
| The Fae Wildwood | Open forest, no straight walls | Illusions and confusion |

### Named monsters

Each has at least one special trait, some speech and a good drop. About 3 in 4 are a hard but fair fight for their floor. About 1 in 4 is far too strong when first met, and the text gives a clear warning before the fight. Some belong to one branch only.

### Gods

Each god has a passive bonus, a small power and a large power at high piety. Each also has one like and one dislike that change how the player acts. The six new gods cover stealth and assassination, allies and summons, elemental destruction, heavy armour, ranged combat, and body mutation. Every background has at least one natural match.

### Growth

- **Storm** and **Summoning** join the four spell schools. Each has 5 spells and a starting background. Chain Lightning moves from arcane to Storm, and arcane gets a replacement.
- **Polearms** hit enemies two tiles away. **Thrown weapons** give melee characters an answer at range.
- **Amulets** are a new equipment slot.

## Constraints

- Plain JavaScript with no build step and no runtime dependencies. `index.html` must still open directly from disk.
- The rules in `src/game.js` stay free of drawing and input, so the tests and the bot can play without a browser.
- A seed must still give the same dungeon every time, including the choice of branches and named monsters.
- Sprites come from Ming-Image on the compute2 server. The original prompts are lost, so a new prompt style must be matched to the current art. The user approves a sample sheet before bulk generation.
- New sprites follow the current format: 64×64 RGBA, 128×128 for major bosses, with hard-edged transparency.
- Saves from before this work cannot continue, because the level structure changes. The game says so clearly and does not crash. After that change, a save made in one phase still loads in later phases.
- A save with every floor visited must fit in browser storage (under 4 MB).

## Success criteria

- All tests pass after every phase, and headless bot games finish with no crash and no stuck game.
- **Floors 1–10 keep today's difficulty.** The baseline of 2026-12-22 is 240 bot games: 15 (6%) killed Vorthas and 112 (47%) reached floor 10. After each phase the figures over 240 games stay within 3–10% and 40–55%.
- The second half is harder than the first. A bot that starts at floor 11 with a typical winning character gets the Orb out in 2–10% of games.
- 1,000 generated floors of every layout type are fully connected, with every stair, door, key and rune reachable.
- Over 200 seeds, each of the 6 branches appears in 55–80% of runs, a full run holds 11–14 named monsters, and none is present in every run.
- No two neighbouring floors use the same layout type, in the main dungeon and in the branches.
- Each named monster, guardian, god and branch has its own sprite, tint or altar look, so the player can tell them apart on the map.
- A person can finish the full loop in the browser: key, door, three runes, boss, Orb, escape and victory screen.

## Decisions

Chosen by the user:

- **How a run is won** → The Orb moves to floor 15 and needs runes from the branches.
- **Branch count** → 6 exist, 4 appear per run, 3 runes are needed.
- **Branch themes** → Balanced mix: hive, frozen deep, sunken temple, clockwork vault, bone gardens, fae wildwood.
- **Branch size** → 3 floors each.
- **Floors 11–15** → The Sundered Deep. Vorthas was the jailer, not the master.
- **Finale** → Final boss, then a short escape from floor 15 to floor 10.
- **Branch danger** → Set by the floor of the entrance.
- **Floor variety** → New layouts plus vaults, on all floors.
- **Named monsters** → 45 in the pool, about 12 per run.
- **Named monster threat** → Mostly fair, about 1 in 4 lethal, with a clear warning.
- **God system** → 10 gods on a deeper three-step system.
- **New gods** → One for each missing playstyle.
- **Growth past floor 10** → New top tier, branch loot, 2 spell schools, new weapon types and amulets.
- **New spell schools** → Storm and Summoning.
- **Difficulty** → Floors 1–10 as now, then steeper.
- **Technical implementation** → Left to Claude.

Chosen by Claude, open to change:

- **Names** → The Jailer's Key, the Eclipse and the six branch names above.
- **New weapon types** → Polearms and thrown weapons.
- **Old saves** → Not carried over.
- **Sprite style** → The user approves one sample sheet before bulk generation.
