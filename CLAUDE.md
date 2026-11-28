# Silver Pines checklist — working rules

A category-card checklist and guide for Silver Pines.
Design: `docs/superpowers/specs/2026-11-27-silver-pines-checklist-design.md`.

## Git and deploying
- Never commit or push unless asked. "commit" means commit only. "deploy" or
  "commit and deploy" means commit and push.
- After deploying, poll the live page until it shows the new `APP_VERSION` string.
- Bump `APP_VERSION` with every change. Exports include it and cover everything stored.

## Writing entries
- Say exactly where things are. Indoors, give floor and orientation ("2F, south-west").
- Say exactly what to do. No "talk to this and that guy" when the answer is known.
- Never invent a location, floor, code, price or count. Mark it unconfirmed.
- If something differs per save, say so and say where to read your own value.
- Give substeps for collectibles inside a quest. Warn about anything missable.
- Cross-check the four guides and note disagreements on the card. Write in our own words.
- When one entry is wrong or vague, check for other cases like it.

## Requirements and spoilers
- A card must not show as available until everything it needs is done. Err on the strict side.
- Requirements include how to get there.
- Codes, puzzle solutions, boss names and ending steps are hidden as `[[?text]]`.
  Never put a spoiler in a card title, gear label or gear hint.

## App behaviour
- Everything obtainable is a card, not only a requirement. Achievements are the
  exception: they were removed on request. Do not add them back, and keep ids `a1`-`a23`
  retired.
- Ticking a card ticks its gear and the reverse. Unticked items still show how to get them.
- After an in-page jump, browser Back returns to the previous position.
- Never renumber or reuse ids. Map reworded steps in `LEGACY_STEP_KEYS`, and run
  `node test/check.js --snapshot` before a release.

## Guides
- https://www.gamespew.com/2026/10/silver-pines-walkthrough/
- https://vgtimes.com/guides/170838-silver-pines-walkthrough-all-puzzles-codes-and-key-items.html
- https://www.neoseeker.com/silver-pines/walkthrough
- https://bonus-action.com/guides/silver-pines-walkthrough-all-puzzles-codes-key-locations/

## Reading sources cheaply
- Save guide pages as text first: `python tools/save_pages.py URL` (or a `.txt` list,
  or a page saved from the browser with Ctrl+S). Output goes to `pages/`.
- Search `pages/` and read only the part you need. Do not re-fetch a saved page.
- One session per chapter or topic. Take short notes (steps in order, items, warnings,
  source file), write from the notes, and open the original only to check a detail.
- Use page text, not screenshots, for reading. A smaller model is enough for extraction.
- Neoseeker's walkthrough URL is only a landing page; the content is on its subpages.
- `pages/` holds other people's writing. It stays out of git.
- The project stays open source.

## Context tools (conclusions, 2026-11-28; licences from search results, not verified)
- Graphify (Apache 2.0, earlier MIT): to be added. Building a graph from documents costs
  tokens, so it pays off only if queried often. Check exact wording against the source file.
- context-mode (ELv2, not open source): optional, only if usage stays high.
- Headroom (Apache 2.0): skipped; subscription and desktop app support unconfirmed.
- agentmemory (Apache 2.0): skipped; does not help with reading.
