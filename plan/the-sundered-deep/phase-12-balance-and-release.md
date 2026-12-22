# Phase 12 — Balance, texts and release check

**Depends on:** 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11 · **Enables:** release

## Goal
Tune the whole game against the success criteria, bring all texts up to date, and check the full loop by hand.

## Files touched
- `src/data.js`, `src/branches.js`, `src/uniques.js`, `src/gods.js`, `src/game.js` — numbers only.
- `src/ui.js` — help, title and victory texts.
- `README.md` — new files, commands and content.
- `test/game.test.mjs` — save size and coverage tests.

## Steps
1. **Wide run.** Run the core set, the Deep set and all 12 backgrounds × 8 races × 3 seeds (288 games). Add a god run: 600 Deep games, 60 for each god. Record results by race, background, god, branch and cause of death in `plan/the-sundered-deep/balance.md`.
2. **Tune in this order:** the Deep numbers, then each branch, then gods, then gear. Change floors 1–10 only if their shares leave the agreed range. No branch may cause more than 40% of all deaths in branches.
3. **Weak spots.** In the Deep set, each background reaches at least floor 12 on average. No god has a success share more than three times the average, in the 600-game god run.
4. **Save size.** Repeat the phase 09 check on the finished game. This phase does not change the save format.
5. **Texts.** Update the help window with branches, runes, traps, amulets, `V` and `D`. Update the README file table.
6. **Full check by hand** in the browser: a new game, one lethal named monster, the key, the gate, 3 branches, the rune door, the Eclipse, the escape and the victory screen. Use fixture saves to reach the late parts.
7. **Performance.** A turn with 22 monsters in view takes under 30 ms, and a new floor under 300 ms.

## Build gate
`npm test`, `npm run balance:check` (40–55% and 3–10%), and `npm run balance:deep` (2–10%)

## Test plan
- Every success criterion in `overview.md` has a test, a bot figure or a line in the hand check. Record the result of each in `balance.md`.
- Two full bot runs with the same seeds give the same results.

## Commit
`chore: balance pass, help texts and release checks for the Sundered Deep`

## Rollback
Revert the commit. It holds only numbers, texts and tests, so this is safe at any time.
