# Silver Pines checklist — design

## Intent
A guide and progress checklist for Silver Pines (Wych Elm / Team17, 2026), built like the
Zelda checklists. Entries say exactly where to go and what to do, cross-checked between
four guides.

## Goals
- One `index.html` that runs from a file or GitHub Pages, with no build step.
- Category cards, each showing what it needs and how to get it.
- Track puzzles, keys and every collectible.

## Not included
- A planner.
- Screenshots or text copied from the guides.
- Publishing or a GitHub repository, until asked.

## Approaches
1. **Category cards on the Ocarina of Time app (chosen by the user: category cards; reusing
   that app is my call).** It already has requirements, gear sync, filters, notes, links,
   export / import and tests. Zelda-only parts (child/adult, day/night, hearts) are removed.
2. Walkthrough in story order. Offered; the user chose category cards instead.
3. A new app from scratch. No benefit over 1.

## Categories
| Category | Count (to verify) | Source of count |
|---|---|---|
| Puzzles and codes | from the guides | |
| Keys and key items | from the guides | |
| Weapons and tools | from the guides | |
| Maps | 11 | Neoseeker list |
| Mementos | from the guides | |
| Memento Vessel Shards | 16 (4 make a slot) | Bonus Action |
| Hip Bags (inventory) | 9 | Bonus Action |
| Coffee machines (stamina) | 7 | Bonus Action; Neoseeker agrees on locations checked |
| Side quests | from the guides | |
| Bosses | from the guides | |
| Achievements | 23 | Neoseeker |
| Endings | 3 | Bonus Action, Neoseeker |

## Each card
Area, category, what it needs, numbered steps, a guide link, and a "missable" warning
where one applies.

## Spoilers
Codes, puzzle solutions, boss names and ending steps are hidden until clicked, with one
switch to show everything. (My proposal; change it if you want everything visible.)
The motel gate code is different in every save, so its card says where to read yours.

## Filters
Category, area, collected / not collected, "I have what's needed", search, hide completed.
Search must not reveal hidden spoilers in the results.

## Sources
GameSpew, VGTimes, Neoseeker and Bonus Action. Facts are checked against at least two
where possible and rewritten in our own words. Where they disagree, the card says so.
Locations give floor and orientation where a source does; otherwise "unconfirmed".

## Rules
The user's working rules go into `CLAUDE.md` in this folder (git only on request, never
invent a location, strict requirements, export with version number, and so on).

## Order of work
1. App shell, rules file and sample cards from the Miner Diner.
2. Keys, key items, weapons and tools.
3. Puzzles and codes, bosses.
4. Maps, Hip Bags, coffee machines.
5. Mementos and shards.
6. Side quests, achievements, endings.
7. Requirement audit against the guides, then one fresh review.

Each batch is shown for review before the next.

## Left to the builder
Look and colours, id scheme, area grouping.
