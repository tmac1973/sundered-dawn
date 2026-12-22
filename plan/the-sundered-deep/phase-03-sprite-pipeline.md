# Phase 03 — Sprite pipeline and style approval

**Depends on:** nothing · **Enables:** 04, 05, 06, 07, 08, 09, 10, 11, 12

## Goal
Build a repeatable way to make sprites on the compute2 server, and find a prompt style that matches the current art. The user approves the style before any bulk work. Prompts are stored, so they cannot be lost again.

## Files touched
- `tools/gen-sprites.mjs` — new; asks the server for candidates and cleans them.
- `assets/sprite-prompts.json` — new; style text, and the prompt, seed and chosen candidate for each sprite.
- `assets/candidates/` — new; working images. Add it to `.gitignore`.
- `package.json` — script `gen`, and `sharp` as a development-only dependency.
- `README.md` — how to add a sprite.

## Steps
1. **Generate.** `npm run gen -- <name>` posts to `http://compute2:3000/v1/images/generations` with model `ming02`, size `512x512` and 4 candidates. The server address comes from `SPRITE_SERVER`, with compute2 as the default.
2. **Clean.** Ming sometimes returns real transparency and sometimes a painted white background, so handle both: threshold alpha at 50%, then flood-fill near-white from the image edge and clear enclosed white gaps. Next, remove loose specks smaller than 0.5% of the sprite, crop, centre with a small margin, reduce to 64×64 (128×128 for sprites marked `big`), then force alpha to 0 or 255.
3. **Contact sheet.** Write one PNG for each batch: candidates at 1× and 4× on dark and light floor tiles, next to three current sprites. `npm run gen -- --pick <name> <n>` copies the chosen one to `assets/sprites/` and records the seed.
4. **Match the style.** Compare against `m_orc`, `m_boss`, `m_spider` and `player_dwarf`. Adjust the shared style text until new sprites sit beside them without looking foreign.
5. **Approval.** Make a sample sheet of 8 new sprites: Pip Quickfinger, the Pale Huntsman, a hive drone, a clockwork sentinel, a spear, an amulet, a rune and the Jailer's Key. The user approves it or asks for changes. Repeat until approved. Phases that depend on this one do not start their art before that.
6. **Checks.** Add a test: each PNG is 64×64 or 128×128, RGBA, and has no partial alpha.

## Build gate
`npm test` and `npm run sprites` (this script exists today)

## Test plan
- Two runs with the same seed give sprites that look the same.
- With the server off, the tool stops with a clear message and changes no files.
- The game itself still runs with no dependencies installed.

## Commit
`feat: reproducible sprite generation with stored prompts`

## Rollback
Revert the commit. The game does not depend on the tool.
