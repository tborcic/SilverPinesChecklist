# Silver Pines Checklist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A single-page category-card checklist and guide for Silver Pines.

**Architecture:** One `index.html` adapted from `D:\work\github\OOTchecklist\index.html`, keeping data and app code in `<script id="data">` and `<script id="app">`. Node scripts in `test/` check the data and behaviour.

**Tech Stack:** Vanilla HTML, CSS, JavaScript; Node for checks. No dependencies.

**Spec:** `docs/superpowers/specs/2026-11-27-silver-pines-checklist-design.md`

## Global Constraints
- Never commit or push unless the user asks.
- Never invent a location, floor, code or count: write "unconfirmed".
- Guide text in our own words; two sources where possible; disagreements noted on the card.
- Ids never renumbered or reused. Reworded steps keep their ticks (`LEGACY_STEP_KEYS`, `test/step-keys.json`).
- Storage keys start with `sp_`; export `app` is `"silver-pines-checklist"` and carries `APP_VERSION` (starts `0.1.0`, bumped each batch).
- Codes, puzzle solutions, boss names and ending steps are hidden until clicked.

## Review Focus
- A spoiler visible before clicking: in card titles, search results, gear list, "Unlocks" chips or tooltips.
- A card shown as available while a key, tool or boss it needs is unticked.
- Importing a Zelda save: refused, nothing changes.
- Missable things without a warning.
- Phone width: no sideways scrolling.

## Shared interfaces
Card: `{ id, type, area, title, requiresGear: [gearId | [anyOf...]], req, missable?: string, guide, desc, steps: [string] }`

| type | id prefix | category |
|---|---|---|
| puzzle | pz | Puzzles and codes |
| key | k | Keys and key items |
| weapon | w | Weapons and tools |
| map | m | Maps |
| memento | mm | Mementos |
| shard | sh | Vessel shards |
| bag | hb | Hip Bags |
| coffee | cf | Coffee machines |
| quest | q | Side quests |
| boss | bs | Bosses |
| achievement | a | Achievements |
| ending | en | Endings |

Spoilers: `[[?text]]` in `desc`, `req` or a step renders as a button that reveals `text`. `title` never contains a spoiler; a boss card's title names the place. `[[id|text]]` links to a card (as in the OoT app). A header switch "Show spoilers" reveals all and is saved.

## Files
- `index.html`, `CLAUDE.md`, `README.md`
- `test/check.js`, `test/smoke.js`, `test/step-keys.json`

---

### Task 1: Shell, rules and Miner Diner samples
- [ ] `CLAUDE.md`: copy the rules from OOTchecklist, replacing game-specific lines.
- [ ] `test/check.js`: unique ids; prefix matches type; known gear; steps present; no spoiler markers in titles or gear labels; no circular requirements; legacy and snapshot rules; no leftover "Zelda", "oot_" or "heart".
- [ ] `test/smoke.js`: spoiler text absent from rendered HTML until revealed, including with a search matching it; owned-only hides unmet cards; gear sync; export/import; Zelda save refused.
- [ ] Run both; expect failure.
- [ ] Build `index.html`: remove age, day/night, heart and token code; add area filter, spoiler rendering, missable badge, counters per category.
- [ ] Sample cards from the Miner Diner: Diner Key, radio frequency puzzle, diner coffee machine, Outskirts map.
- [ ] Run both; expect `OK`. Stop for review.

### Task 2: Keys, key items, weapons and tools
- [ ] Read all four guides fully; keep a source list of every area and item.
- [ ] Add cards; checks `OK`; report disagreements. Stop for review.

### Task 3: Puzzles, codes and bosses
- [ ] Add cards, solutions hidden; checks `OK`. Stop for review.

### Task 4: Maps, Hip Bags, coffee machines
- [ ] Add to `check.js`: 11 `map`, 9 `bag`, 7 `coffee` (change a count only if two guides show it is wrong, and say so). Expect failure.
- [ ] Add cards; checks `OK`. Stop for review.

### Task 5: Mementos and shards
- [ ] Add to `check.js`: 16 `shard`; memento count as the research shows. Expect failure.
- [ ] Add cards; checks `OK`. Stop for review.

### Task 6: Side quests, achievements, endings
- [ ] Add to `check.js`: 23 `achievement`, 3 `ending`. Expect failure.
- [ ] Add cards with missable warnings; checks `OK`. Stop for review.

### Task 7: Audit and review
- [ ] Compare every card's requirements with each guide's route; list differences and apply after agreement.
- [ ] One fresh reviewer checks the whole app against Review Focus and the guides.
