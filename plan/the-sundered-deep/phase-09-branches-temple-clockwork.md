# Phase 09 — Sunken Temple and Clockwork Vault

**Depends on:** 01, 02, 03, 04, 06, 07, 08 · **Enables:** 10, 11, 12

## Goal
Add two branches. Every run now has 4 branches and needs 3 runes, which is the final rule.

## Files touched
- `src/branches.js`, `src/layouts.js`, `src/vaults.js`, `src/traits.js` — content.
- `src/game.js`, `src/tiles.js`, `src/view.js`, `src/ui.js` — traps and tide.
- `tools/bot.mjs`, `assets/sprites/`, `src/sprites.js`, `test/*.mjs`.

## Steps
1. **Traps.** Add `l.traps: [{ at, kind, seen }]` with kinds `dart`, `blade`, `alarm` and `gate` (closes doors for 15 turns). The chance to notice one each turn within 3 tiles is 20% plus 2% for each point of dexterity above 10. A seen trap is drawn and auto-explore avoids it. Traps appear only in the Clockwork Vault, 6–10 on each floor, never beside an exit. Damage: dart 1d(danger) and poison, blade 2d(danger); alarm wakes the floor.
2. **The Sunken Temple.** Layout `causeway`: halls crossed by walkways over deep water. The tide turns shallow tiles deep and back every 60 turns, with a 5-turn warning. A rising tide skips a tile that holds the player or a land monster. A falling tide drains every tidal tile without exception. At least one dry route always joins the exits. Layouts for floors 1 and 2: `causeway` then `islands`. Monsters: Drowned Acolyte, Eel (hidden in water, uses `waterambush`), Tide Priest (heals), Coral Golem, Siren (pulls you towards her), Deep Crab. Guardian: **Ithmaal, the Tidebound**, who cannot be hurt while he is in deep water. He stays on tidal tiles and never enters permanent deep water, so he can always be hurt at low tide. Artifacts: **Tidecaller** (archmage's staff +6, spell power +25), **Pearl of Breath** (amulet, walk in deep water but not lava), **Scaled Vestment** (scale mail +7, evasion +4).
3. **The Clockwork Vault.** Layouts for floors 1 and 2: `gearworks` (exact symmetric halls) then `blocks`, both with traps. Monsters: Sentinel, Spring Hound (fast), Repeater (ranged), Mender (repairs others), Shield Automaton (blocks from the front), Bomb Beetle (explodes on death). All resist poison and draining, and are weak to lightning. Guardian: **The Regulator**, with a fixed 6-turn cycle of attacks that the player can learn. Artifacts: **Mainspring** (arbalest +6, 25% faster), **Regulator's Plate** (crystal plate +6, immune to slowing), **Gauge Ring** (slaying +5, all traps are seen).
4. **Roles:** Acolyte plain; Eel, Hound fast; Tide Priest, Siren, Repeater, Mender caster; Coral Golem, Deep Crab, Sentinel, Shield Automaton guard; Bomb Beetle swarm.
5. **Vaults.** 4 new vaults, 2 for each branch.
6. **Save size.** This is the first phase with 27 places. Build a game with all of them visited; the save must be under 4 MB and take under 50 ms. Store tiles and seen maps as run-length text, and let the loader read both forms.
7. **Bot.** Wait for low tide when the way is blocked, and walk around seen traps.

## Build gate
`npm test`, `npm run balance:check`, and `npm run balance:deep` with 2–12% success.

## Test plan
- 1,000 floors of each layout, with the tide high and low: exits and rune reachable.
- With Ithmaal on any tidal tile, the falling tide always leaves him open to damage.
- Each trap kind works, and auto-explore avoids a seen trap.
- Each new game has 4 branches and `needs: 3`. A phase 08 save keeps `needs: 2`.
- In the browser: watch one tide change and set off one trap.

## Commit
`feat: the Sunken Temple and the Clockwork Vault`

## Rollback
Revert the commit. New games return to 2 branches; saves inside these branches cannot continue.
