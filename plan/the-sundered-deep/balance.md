# Balance record for the Sundered Deep

Measured on 2026-12-22 with the bot in `tools/bot.mjs`. The same seeds always give the same results:
two runs of the Deep set gave identical reports.

## Results against the success criteria

| Criterion | Result | Where it is checked |
| --- | --- | --- |
| Bot games finish, none stuck | 0 stuck in 640 + 240 + 288 + 600 games | `balance:check`, `balance:deep`, `balance:wide`, `balance:gods` |
| 40-55% reach floor 10 | 51.1% of 640 | `balance:check` |
| 3-10% kill Vorthas | 6.3% of 640 | `balance:check` |
| 2-10% escape with the Orb, from floor 11 | 9.6% of 240 | `balance:deep` |
| Every floor joined, all goals reachable | 1,000 floors for each layout | `dungeon.test.mjs`, `branches.test.mjs` |
| Each branch in 55-80% of runs | Yes, over 200 seeds | `branches.test.mjs` |
| 11-14 named monsters in a full run, none in every run | Yes, over 200 seeds | `uniques.test.mjs` |
| Neighbouring floors never share a layout | Yes | `dungeon.test.mjs`, `branches.test.mjs` |
| Save under 4 MB and 50 ms with every floor visited | Yes | `branches.test.mjs` |
| Crowded turn under 30 ms, new floor under 300 ms | 0.1 ms and 2.5 ms (middle values) | `deep.test.mjs` |
| No branch causes over 40% of branch deaths | Highest: the Sunken Temple, 31% of the wide set | `balance:wide` |
| Each background averages floor 12 or deeper in the Deep set | Lowest: ranger, 13.4 | `balance:deep` |
| No god over three times the average success | Average 6 of 60. Highest: Brannoc, 11 | `balance:gods` |

## Hand check in the browser

A script pressed the keys of the real page. Health was refilled before each step, so this shows that the loop works, not that it is fair.

1. **New game to the rune door** (seed 77, one sitting): deadly warning on floor 4, the key on floor 10, the gate, then the
   Brass, Amber and Rimeglass Runes, and the rune door on floor 15 at turn 10,936. The script did not dodge, and died to the Eclipse's beams.
   The death screen was correct.
2. **Rune door to victory** (seed 77, a prepared level 27 fighter that starts on floor 15): the Eclipse, the three shards,
   the Orb, the Dusk Hunters, four floors up, and the victory screen.

No new errors appeared in the browser console.

## Deep set (240 games)

Average deepest danger, with escapes out of 20: fighter 13.7 (4), reaver 14.8 (3), acolyte 14.7 (2), rogue 14.1 (5),
ranger 13.4 (0), monk 15.4 (8), pyromancer 14.8 (0), cryomancer 13.8 (0), necromancer 14.2 (0), arcanist 14.6 (0),
stormcaller 14.9 (0), summoner 14.5 (1). Runes held: 1.60 on average. Took the Orb: 19.2%.

## Wide set (288 games, every background with every race)

38 escaped.

- **Race:** human 13.9 (4), dwarf 14.8 (10), elf 13.8 (3), minotaur 13.8 (7), mycon 14.4 (2), ratkin 14.4 (6), revenant 13.9 (1), drakeling 15.1 (5)
- **Background:** fighter 14.5 (7), reaver 14.9 (5), acolyte 14.6 (3), rogue 14.3 (9), ranger 12.9 (1), monk 15.2 (9), pyromancer 13.5 (0), cryomancer 13.1 (0), necromancer 13.0 (1), arcanist 15.1 (0), stormcaller 14.7 (1), summoner 15.7 (2)
- **Deaths in branches:** Temple 31%, Hive 21%, Rimeglass 21%, Clockwork 17%, Bone Gardens 6%, Wildwood 3%
- **Top causes:** the Eclipse 66, dusk hunters 22, light-eaters 17, Vorthas's Regret 15, Ithmaal 13, hollow pilgrims 13

## God set (600 games, 60 for each god)

60 escaped: Brannoc 11, Kharos 9, Lumenna 8, Vesk 7, Nyxoth 6, Orumai 6, Quillith 5, Isfara 4, Zimbel 2, Ashael 2.
This set ran just before Ithmaal's wave was slowed from every 7 turns to every 9.

## Numbers that differ from the plan

| What | Plan | Now | Why |
| --- | --- | --- | --- |
| The Eclipse | 300 base health, 32 damage | 1,300 and 66 | Too many games escaped with the planned numbers |
| Its shards | Return with full health | Return with 60% of their last health | A weak attacker could never finish the fight |
| Branch guardians | 200 health, 22 damage at danger 14 | 300 and 28 | As above |
| Dusk hunters | 60 health, 24 damage | 90 and 36 | As above |
| Fists | Grew evenly with skill | Grow at 40% speed past skill 14 | Monks won more than half of their games |
| Mana | 1.5 for each point of Spellcasting | 3 more for each point past 10 | Full mana killed about three monsters in the Deep |
| Necromancy | No effect on the undead | Half damage from skill 12 | Much of the Deep is undead |

## Difficulty levels

Added on 2026-12-23. Easy is the game as measured above; its figures did not change. Standard and Hard have more monsters
that give less experience each, more of them awake, less treasure, and stronger monsters. The effect starts on floor 3,
is full on floor 8, and is half from floor 11 on.

| Level | Reached floor 10 | Killed Vorthas | Escaped, from floor 11 |
| --- | --- | --- | --- |
| Easy (640 and 240 games) | 51.1% | 6.3% | 9.6% |
| Easy, with a bot that dodges on every floor (320 games) | 51.3% | 28.1% | |
| Standard, with that bot (640 and 240 games) | 28.6% | 10.0% | 5.4% |
| Hard, with that bot (640 and 240 games) | 18.1% | 4.7% | 2.9% |

- More monsters alone made the game easier (50% more: Vorthas killed in 42.5%), because they are experience. So each
  kill gives less when there are more of them.
- The full effect on floor 11 and below was too much: on Hard, 56% died on floor 11 and nobody escaped.
- The runs from floor 11 start with the same made-up character on every level, so on Standard and Hard they carry
  a little more treasure than a real one would.

## Limits of these figures

- **The bot dodges better from floor 11 on.** On floors 1-10 it keeps its old habits, so that the figures can be
  compared with the baseline. With the better dodging everywhere, it killed Vorthas in 24.8% of games. A careful
  person will therefore find floors 1-10 easier than the bot does.
- **Pure casters rarely escape.** They now get deep enough, but the bot seldom beats the Eclipse with spells. It does not
  save mana, step back or use corners, so a person should do better. Nobody has measured that.
- **The Deep sets start on floor 11** with a made-up character of level 17, not with one that was played there.
- 240 games give about ±4 points on the escape rate, so 9.6% is close to the upper limit of 10%.
