// Runs the page scripts against a minimal fake DOM and checks behaviour. Run: node test/smoke.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const block = id => html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'))[1];
const els = {};
const defaults = { "type-filter": "all", "area-filter": "all", "status-filter": "all" };
const el = id => els[id] || (els[id] = { value: defaults[id] || "", checked: false, innerHTML: "", textContent: "", style: {}, classList: { add() {}, remove() {} }, scrollIntoView() {} });
const store = {};
const ctx = {
  document: { getElementById: el, addEventListener() {}, createElement: () => ({}), body: { appendChild() {} } },
  window: { scrollY: 0, scrollTo() {}, addEventListener() {} },
  history: { replaceState() {}, pushState() {} },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
  confirm: () => true, alert() {}, setTimeout: () => 0, clearTimeout() {}
};
vm.createContext(ctx);
vm.runInContext(block("data"), ctx);
vm.runInContext(block("app") + "\n;this.T = { toggleItem, toggleGear, setAllGear, toggleAllSteps, toggleUnlocks, onOwnedOnlyChange, reveal, onSpoilersChange, buildExport, applyImport, state: () => ({ checkedSet, ownedGearSet }) };", ctx);
const T = ctx.T;
const page = () => el("app").innerHTML + el("inventory-grid-container").innerHTML;
const render = () => vm.runInContext("render()", ctx);

const owned = () => el("owned-only-filter").checked;
const setOwned = on => { el("owned-only-filter").checked = on; T.onOwnedOnlyChange(); };
render();
assert(owned() && !page().includes('id="item-m1"') && page().includes('id="item-pz1"'), "Items I Have On Me starts on");
setOwned(false);
T.toggleAllSteps(true);
assert(page().includes('id="item-pz1"'), "cards render");
assert(!page().includes("89.0"), "spoiler is hidden, including in steps and tooltips");
el("search").value = "89.0"; render();
assert(!page().includes('id="item-pz1"') && !page().includes("89.0"), "search does not look inside spoilers");
el("search").value = ""; render();
T.reveal("pz1", 0);
assert(page().includes("89.0"), "clicking reveals the spoiler");
el("show-spoilers").checked = true; T.onSpoilersChange();
assert(!page().includes('class="spoiler"'), "the switch reveals everything");
el("show-spoilers").checked = false; T.onSpoilersChange();

setOwned(true);
assert(!page().includes('id="item-m1"'), "a card with a missing key is hidden by Items I Have On Me");
setOwned(false);
T.toggleItem("k1");
assert(T.state().ownedGearSet.has("g_diner_key"), "ticking a card ticks its gear");
T.toggleGear("g_diner_key");
assert(!T.state().checkedSet.has("k1"), "unticking gear unticks its card");

T.toggleItem("k1");
const save = JSON.parse(JSON.stringify(T.buildExport()));
assert.strictEqual(save.app, "silver-pines-checklist");
assert.strictEqual(save.version, vm.runInContext("APP_VERSION", ctx));
T.toggleItem("k1"); T.applyImport(save);
assert(T.state().checkedSet.has("k1"), "import restores ticks");
assert.throws(() => T.applyImport({ app: "other-checklist", checked: [] }), "another game's save is refused");
assert(T.state().checkedSet.has("k1"), "a refused import changes nothing");
// Ticking every memento ticks the collection box
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
for (let n = 1; n <= 25; n++) T.toggleItem("mm" + n);
assert(T.state().ownedGearSet.has("g_all_mementos"), "the collection box ticks itself");

// The box follows its cards both ways, and bulk or manual ticks cannot force it
T.toggleItem("mm1");
assert(!T.state().ownedGearSet.has("g_all_mementos"), "unticking one memento unticks the box");
T.toggleGear("g_all_mementos");
assert(!T.state().ownedGearSet.has("g_all_mementos"), "the box cannot be ticked by hand");
T.setAllGear(true);
assert(T.state().ownedGearSet.has("g_all_mementos"), "Check All ticks every memento, so the box follows");

// A save that ticked a removed achievement card still loads, without it
T.applyImport({ app: "silver-pines-checklist", checked: ["a1", "k1"] });
assert.deepStrictEqual([...T.state().checkedSet], ["k1"], "removed cards are dropped from old saves");

// Importing never switches spoilers on
el("show-spoilers").checked = false; T.onSpoilersChange();
T.applyImport({ app: "silver-pines-checklist", ui: { spoilers: true } });
assert(page().includes('class="spoiler"') || !el("app").innerHTML.includes("spoiled"), "import keeps your spoiler setting");

// A long Unlocks list starts folded, and stays open through a redraw once opened
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
const unlockChips = id => {
  const card = el("app").innerHTML.split('id="item-' + id + '"')[1].split('class="item-meta"')[0];
  return (card.split(">Unlocks</span>")[1].match(/class="link-chip/g) || []).length;
};
assert(unlockChips("bs1") <= 8, "a long unlock list is folded, found " + unlockChips("bs1"));
assert(/\+\d+ more/.test(el("app").innerHTML), "the button says how many are hidden");
T.toggleUnlocks("bs1");
assert(unlockChips("bs1") > 100, "opening shows them all");
render();
assert(unlockChips("bs1") > 100, "it stays open after a redraw");
T.toggleUnlocks("bs1");
assert(unlockChips("bs1") <= 8, "it folds again");

// No card is listed above a card it needs from the same section
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
const misplaced = () => vm.runInContext(`(() => {
  const out = [];
  for (const section of document.getElementById("app").innerHTML.split('class="section-title"').slice(1)) {
    const shown = [...section.matchAll(/id="item-([a-z0-9]+)"/g)].map(m => m[1]);
    shown.forEach((cardId, n) => (ITEM_BY_ID[cardId].requiresGear || []).forEach(g => {
      if (shown.indexOf(GEAR_TO_CARD[g]) > n) out.push(cardId + " above " + GEAR_TO_CARD[g]);
    }));
  }
  return out.join(", ");
})()`, ctx);
assert.strictEqual(misplaced(), "", "listed above a prerequisite");
const sections = [...el("app").innerHTML.matchAll(/class="section-title"[^>]*>\s*<span>([^<]+)</g)].map(m => m[1]);
assert.strictEqual(sections.indexOf("Ferry Office"), sections.indexOf("Crimson Bear Motel") + 1, "the ferry office follows the motel");
// An old save that ticked a puzzle gets its new item without re-ticking
T.applyImport({ app: "silver-pines-checklist", checked: ["pz4"], ui: { ownedOnly: false } });
assert(T.state().ownedGearSet.has("g_locker_code"), "old ticks carry over");

// Items I Have On Me is remembered; a save from before it was stored starts with it on
setOwned(false);
assert.strictEqual(T.buildExport().ui.ownedOnly, false, "the choice is saved");
T.applyImport({ app: "silver-pines-checklist" });
assert(owned(), "an older save starts with it on");

// Completed cards can be listed in the order they were ticked, latest first
const shownIds = () => [...el("app").innerHTML.matchAll(/id="item-([a-z0-9]+)"/g)].map(m => m[1]);
for (const cardId of ["cf1", "k1", "hb9", "pz1"]) T.toggleItem(cardId);
el("status-filter").value = "history"; render();
assert.deepStrictEqual(shownIds(), ["pz1", "hb9", "k1", "cf1"], "latest first, even with unmet requirements: " + shownIds());
assert(el("app").innerHTML.includes("Completed, newest first"), "one list with its own heading");
T.applyImport(JSON.parse(JSON.stringify(T.buildExport())));
assert.deepStrictEqual(shownIds(), ["pz1", "hb9", "k1", "cf1"], "the order survives a save and load");
T.toggleItem("cf1"); T.toggleItem("cf1");
assert.strictEqual(shownIds()[0], "cf1", "ticking again moves a card to the top");
T.applyImport({ app: "silver-pines-checklist" });
assert(el("app").innerHTML.includes("Nothing completed yet"), "empty history says so");
el("status-filter").value = "all"; render();

// Ticking a card brings its section's heading to the top of the screen
const scrolled = [];
const ITEM = id => vm.runInContext("ITEM_BY_ID", ctx)[id];
const slug = name => vm.runInContext("sectionId", ctx)(name);
const watch = name => { el(slug(name)).scrollIntoView = o => scrolled.push([name, o.block]); };
const areas = [...new Set(vm.runInContext("ITEMS", ctx).map(i => i.area))];
areas.forEach(watch);
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
T.toggleItem("pz1");
assert.deepStrictEqual(scrolled, [[ITEM("pz1").area, "start"]], "ticking shows the card's section: " + JSON.stringify(scrolled));
assert(el("app").innerHTML.includes('id="' + slug(ITEM("pz1").area) + '"'), "the heading carries the id");
scrolled.length = 0; T.toggleItem("pz1");
assert.strictEqual(scrolled.length, 0, "unticking leaves the page where it is");

// Ticking every step counts as ticking the card
const stepIds = vm.runInContext('ITEM_BY_ID.pz2.steps.map((_, n) => stepKey(ITEM_BY_ID.pz2, n))', ctx);
stepIds.forEach(k => vm.runInContext("toggleSubStep", ctx)(k, "pz2"));
assert.deepStrictEqual(scrolled, [[ITEM("pz2").area, "start"]], "the last step shows the section once: " + JSON.stringify(scrolled));

// Ticking cards never moves a section up or down the page
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
const headings = () => [...el("app").innerHTML.matchAll(/class="section-title"[^>]*>\s*<span>([^<]+)</g)].map(m => m[1]);
const was = headings();
assert(was.length > 10, "headings found: " + was.length);
for (const cardId of ["k1", "k2", "k3"]) { T.toggleItem(cardId); assert.deepStrictEqual(headings(), was, "order changed after ticking " + cardId); }

// When the last card of a section is ticked away, the section that followed it is shown
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
const shown = () => [...el("app").innerHTML.matchAll(/class="section-title"[^>]*>\s*<span>([^<]+)</g)].map(m => m[1].replace(/&#39;/g, "'"));
const [first, second] = shown();
const inFirst = vm.runInContext("ITEMS", ctx).filter(i => i.area === first).map(i => i.id);
inFirst.slice(0, -1).forEach(id => T.toggleItem(id));
scrolled.length = 0; T.toggleItem(inFirst[inFirst.length - 1]);
assert(!shown().includes(first), "the finished section is gone");
assert.deepStrictEqual(scrolled, [[second, "start"]], "the next one is shown: " + JSON.stringify(scrolled));

// On a phone the items panel starts closed, even if it was left open; elsewhere it is remembered
const panelAtStart = (isPhone, saved) => {
  const made = {};
  const get = id => made[id] || (made[id] = { value: defaults[id] || "", checked: false, innerHTML: "", textContent: "", style: {}, classList: { add() {}, remove() {} } });
  const fresh = vm.createContext({ ...ctx, document: { ...ctx.document, getElementById: get },
    window: { ...ctx.window, matchMedia: () => ({ matches: isPhone }) },
    localStorage: { getItem: k => (k === "sp_inv_open" ? saved : null), setItem() {} } });
  vm.runInContext(block("data"), fresh);
  vm.runInContext(block("app") + "\n;this.toggle = toggleInventoryPanel;", fresh);
  const first = get("inventory-panel").style.display;
  fresh.toggle();
  return [first, get("inventory-panel").style.display];
};
assert.deepStrictEqual(panelAtStart(true, "true"), ["none", "block"], "closed on a phone, and it still opens");
assert.deepStrictEqual(panelAtStart(true, null), ["none", "block"], "closed on a first visit by phone");
assert.deepStrictEqual(panelAtStart(false, null), ["block", "none"], "open on a wide screen");
assert.deepStrictEqual(panelAtStart(false, "false"), ["none", "block"], "a wide screen remembers closed");

// The phone rule never overwrites the saved choice, and an import does not reopen the panel
const phoneRun = isPhone => {
  const made = {}, kept = { sp_inv_open: "true" };
  const get = id => made[id] || (made[id] = { value: defaults[id] || "", checked: false, innerHTML: "", textContent: "", style: {}, classList: { add() {}, remove() {} }, scrollIntoView() {} });
  const fresh = vm.createContext({ ...ctx, document: { ...ctx.document, getElementById: get },
    window: { ...ctx.window, matchMedia: () => ({ matches: isPhone }) },
    localStorage: { getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = v; } } });
  vm.runInContext(block("data"), fresh);
  vm.runInContext(block("app") + "\n;this.api = { toggleItem, applyImport, buildExport };", fresh);
  fresh.api.toggleItem("k1");
  const afterTick = [kept.sp_inv_open, fresh.api.buildExport().invOpen];
  fresh.api.applyImport({ app: "silver-pines-checklist", invOpen: true });
  return [...afterTick, get("inventory-panel").style.display];
};
assert.deepStrictEqual(phoneRun(true), ["true", true, "none"], "phone: " + JSON.stringify(phoneRun(true)));
assert.deepStrictEqual(phoneRun(false), ["true", true, "block"]);

// Hide Steps works while searching, and a new search opens the steps again
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
const stepsShown = id => el("app").innerHTML.split('id="item-' + id + '"')[1].split('id="item-')[0].includes('class="sub-checklist open"');
const press = id => vm.runInContext("toggleStepsPanel", ctx)(id);
el("search").value = "radio"; render();
assert(stepsShown("pz1"), "a search opens the steps");
press("pz1");
assert(!stepsShown("pz1"), "Hide Steps hides them");
assert.strictEqual(T.buildExport().openSteps.length, 0, "without touching what is saved");
press("pz1");
assert(stepsShown("pz1"), "and Steps shows them again");
press("pz1"); el("search").value = "radio b"; render();
assert(stepsShown("pz1"), "a new search starts open");
T.toggleAllSteps(false);
assert(!stepsShown("pz1"), "Collapse All works during a search");
el("search").value = ""; render();

// The Steps button carries no "done so far" count
T.applyImport({ app: "silver-pines-checklist" });
const labels = [...el("app").innerHTML.matchAll(/class="toggle-steps-btn" onclick="toggleStepsPanel[^>]*>([^<]*)</g)].map(m => m[1]);
assert(labels.length > 0, "steps buttons found");
assert(labels.every(l => l === "Steps" || l === "Hide Steps"), "no count on the button: " + labels[0]);

// Codes List: one short list of every code, still hidden until asked for
const CODES = vm.runInContext("typeof CODES === 'undefined' ? [] : CODES", ctx);
const toggleCodes = () => vm.runInContext("toggleCodesView()", ctx);
const codesShown = () => el("app").innerHTML.includes('class="code-row');
const codesOn = on => { if (codesShown() !== on) toggleCodes(); };
const rows = () => (el("app").innerHTML.match(/class="code-row/g) || []).length;
T.applyImport({ app: "silver-pines-checklist" });
// The button closes the items panel if it is open, and says how to get back
if (el("inventory-panel").style.display === "none") vm.runInContext("toggleInventoryPanel()", ctx);
codesOn(true);
assert.strictEqual(el("inventory-panel").style.display, "none", "pressing it closes the items panel");
assert.strictEqual(el("codes-view").textContent, "Back to Cards");
codesOn(false);
assert.strictEqual(el("codes-view").textContent, "Codes List");
assert.strictEqual(el("inventory-panel").style.display, "block", "going back shows the panel as you left it");
assert.strictEqual(store.sp_inv_open, "true", "the codes list does not change your saved choice");
codesOn(true);
vm.runInContext("toggleInventoryPanel()", ctx);
assert.strictEqual(el("inventory-panel").style.display, "block", "the panel can still be opened among the codes");
vm.runInContext("toggleInventoryPanel()", ctx);
assert.strictEqual(el("inventory-panel").style.display, "none");
codesOn(false);
assert.strictEqual(store.sp_inv_open, "true", "and that is not saved either");
codesOn(true);
assert.strictEqual(rows(), CODES.length, "every code has a row, whatever you own: " + rows());
assert(!el("app").innerHTML.includes("6671") && !el("app").innerHTML.includes("55266624"), "codes start hidden");
assert(!el("app").innerHTML.includes('id="item-'), "no cards in this view");
T.reveal("code-pz4", 1);
assert(el("app").innerHTML.includes("6671") && !el("app").innerHTML.includes("58883"), "one code at a time");
el("show-spoilers").checked = true; T.onSpoilersChange();
assert(el("app").innerHTML.includes("55266624") && !el("app").innerHTML.includes('class="spoiler"'), "Show Spoilers shows them all");
el("show-spoilers").checked = false; T.onSpoilersChange();
el("area-filter").value = "Sewers"; render();
assert.strictEqual(rows(), CODES.filter(c => vm.runInContext("ITEM_BY_ID", ctx)[c.card].area === "Sewers").length, "the area filter works");
el("area-filter").value = "all";
el("search").value = "6671"; render();
assert.strictEqual(rows(), 0, "search never confirms a code");
el("search").value = "freezer"; render();
assert.strictEqual(rows(), 1, "search finds by place");
el("search").value = "";
T.toggleItem("pz1"); render();
assert(el("app").innerHTML.includes('class="code-row done'), "a done card's code is marked");
vm.runInContext('jumpTo("pz2")', ctx);
assert(!codesShown() && el("app").innerHTML.includes('id="item-pz2"'), "opening a card leaves the list");
codesOn(false);

// ---- header: only the everyday controls are always on screen
const head = html.slice(html.indexOf("<header>"), html.indexOf("</header>"));
const panelAt = head.indexOf('id="filter-panel"'), menuAt = head.indexOf('class="menu-list"');
assert(panelAt > 0 && menuAt > 0, "a filter panel and a menu exist");
for (const part of ['id="search"', 'id="codes-view"', 'id="owned-only-filter"', 'id="hide-completed-filter"', 'id="show-spoilers"', "toggleInventoryPanel()"])
  assert(head.indexOf(part) > 0 && head.indexOf(part) < panelAt, part + " stays visible");
for (const part of ['id="stats"', 'id="type-filter"', 'id="area-filter"', 'id="status-filter"', 'id="sort-mode"', 'id="group-mode"'])
  assert(head.indexOf(part) > panelAt, part + " is behind Filters");
for (const part of ["toggleAllSteps(true)", "toggleAllSteps(false)", "exportProgress()", "import-file", "resetProgress()"])
  assert(head.indexOf(part) > menuAt && head.indexOf(part) < panelAt, part + " is in the menu");
const call = code => vm.runInContext(code, ctx);
T.applyImport({ app: "silver-pines-checklist" });
assert.strictEqual(el("filter-panel").style.display, "none", "filters start closed");
call("toggleFilters()");
assert.strictEqual(el("filter-panel").style.display, "block");
call("toggleFilters()");
assert.strictEqual(el("filters-btn").textContent, "Filters");
el("area-filter").value = "Sewers"; el("status-filter").value = "unchecked"; render();
assert.strictEqual(el("filters-btn").textContent, "Filters (2)", "a closed panel still says it is filtering");
el("area-filter").value = "all"; el("status-filter").value = "all"; render();
assert(el("total-count").textContent.startsWith("0 / "), "the total stays visible: " + el("total-count").textContent);

// ---- the pop-up is one sentence with Undo beside it
T.toggleItem("k1");
assert(el("toast").innerHTML.startsWith("<span>Marked "), "the sentence is one piece");
T.toggleItem("k1");

// ---- search finds cards you cannot do yet, and marks them
const card = id => el("app").innerHTML.split('id="item-' + id + '"')[1];
el("search").value = "cinema"; render();
const found = [...el("app").innerHTML.matchAll(/id="item-([a-z0-9]+)"/g)].map(m => m[1]);
assert(found.includes("k17"), "search includes unavailable cards: " + found);
assert(card("k17").split('class="item-desc"')[0].includes("Missing "), "and says what is missing");
el("search").value = ""; render();
assert(!el("app").innerHTML.includes('id="item-k17"'), "without a search they stay hidden");

// ---- floating Search and Codes after scrolling
const quick = [];
el("quick-bar").classList = { add: c => quick.push("+" + c), remove: c => quick.push("-" + c) };
ctx.window.scrollY = 900; call("onQuickScroll()");
ctx.window.scrollY = 0; call("onQuickScroll()");
assert.deepStrictEqual(quick, ["+show", "-show"], "shown only once you have scrolled");
call("toggleCodesView()");
assert.strictEqual(el("quick-codes").textContent, "Cards");
call("toggleCodesView()");
assert.strictEqual(el("quick-codes").textContent, "Codes");

// ---- items panel: closed groups with counts, and a search
const inv = () => el("inventory-grid-container").innerHTML;
const openGrids = () => (inv().match(/class="inv-grid"(?! hidden)/g) || []).length;
const groupCount = (inv().match(/class="inv-group-title"/g) || []).length;
assert(groupCount > 1 && openGrids() === 0, "groups start closed: " + openGrids() + " of " + groupCount);
assert(/class="inv-group-title"[^>]*>[^<]+<span[^>]*>0 \/ \d+/.test(inv()), "each group shows its count");
call('toggleInvGroup("Mementos")');
assert.strictEqual(openGrids(), 1, "a group opens");
call('toggleInvGroup("Mementos")');
el("inv-search").value = "diner key"; call("renderInventory()");
assert(openGrids() === 1 && inv().includes("Diner Key") && !inv().includes("Cat Collar"), "search narrows and opens");
el("inv-search").value = "zzzz"; call("renderInventory()");
assert(inv().includes("No items match"));
el("inv-search").value = ""; call("renderInventory()");

// ---- no tags that only repeat the heading or the filter
const tags = id => card(id).split('class="item-desc"')[0];
T.applyImport({ app: "silver-pines-checklist" });
assert(!tags("k1").includes('class="tag day"') && tags("k1").includes('class="tag key"'), "no area tag under its area heading");
assert(!tags("k1").includes("Ready"), "no Ready tag when only ready cards are listed");
setOwned(false);
assert(tags("k1").includes("Ready"), "Ready is shown when unready cards are listed too");
setOwned(true);
el("group-mode").value = "type"; call("onGroupChange()");
assert(tags("k1").includes('class="tag day"') && !tags("k1").includes('class="tag key"'), "grouped by category: area tag instead");
el("group-mode").value = "area"; call("onGroupChange()");

// Ticking a memento in the items panel ticks its card, and all 25 tick the box
T.applyImport({ app: "silver-pines-checklist" });
vm.runInContext('ITEMS.filter(i => i.type === "memento").forEach(i => toggleGear(CARD_TO_GEAR[i.id]))', ctx);
assert.strictEqual([...T.state().checkedSet].filter(i => /^mm/.test(i)).length, 25, "the cards follow");
assert(T.state().ownedGearSet.has("g_all_mementos"), "the All 25 box follows");
T.applyImport({ app: "silver-pines-checklist", checked: ["mm2"] });
assert.strictEqual(T.state().ownedGearSet.size, 1, "an older save gets its memento without re-ticking");

// Each group of the items panel is in A to Z order, numbers read as numbers
T.applyImport({ app: "silver-pines-checklist" });
el("inv-search").value = ""; vm.runInContext("renderInventory()", ctx);
const grids = el("inventory-grid-container").innerHTML.split('class="inv-group-title"').slice(1)
  .map(g => [...g.matchAll(/class="inv-label">([^<]*)</g)].map(m => m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&")));
assert(grids.length > 1 && grids.every(g => g.length), "groups found");
for (const labels of grids) {
  const sorted = [...labels].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  assert.deepStrictEqual(labels, sorted, "A to Z, but starts " + labels.slice(0, 3).join(" | "));
}

// ---- every link inside the page is a real link, so middle click opens it in a new tab
T.applyImport({ app: "silver-pines-checklist", ui: { ownedOnly: false } });
el("inv-search").value = ""; render();
const everything = () => el("app").innerHTML + el("inventory-grid-container").innerHTML;
const jumps = html => [...html.matchAll(/<(\w+)[^<>]*?(?:jumpTo|openLink)\([^<>]*>/g)];
const slugOf = id => vm.runInContext("cardSlug", ctx)(id);
const checkLinks = (where, text) => {
  const found = jumps(text);
  assert(found.length > 0, where + ": links found");
  for (const m of found) {
    assert.strictEqual(m[1], "a", where + " is not a link: " + m[0]);
    const target = m[0].match(/openLink\(event, ?'([a-z0-9]+)'\)/);
    assert(target && m[0].includes('href="#' + slugOf(target[1]) + '"'), where + " has no address: " + m[0]);
  }
};
checkLinks("cards and items", everything());
vm.runInContext("toggleCodesView()", ctx);
checkLinks("codes list", el("app").innerHTML);
vm.runInContext("toggleCodesView()", ctx);

// a plain click stays on the page; middle, Ctrl and Shift clicks are left to the browser
const click = extra => {
  const e = { button: 0, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra };
  el("app").innerHTML = "";
  vm.runInContext("openLink", ctx)(e, "k17");
  return [e.prevented, el("app").innerHTML.includes('id="item-k17"')];
};
T.applyImport({ app: "silver-pines-checklist" });
assert.deepStrictEqual(click({}), [true, true], "left click jumps");
for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
  T.applyImport({ app: "silver-pines-checklist" });
  assert.deepStrictEqual(click(extra), [false, false], "left to the browser: " + JSON.stringify(extra));
}

// ---- the new tab opens on that card, and the two tabs share ticks
const listeners = {};
const tab = (hash, shared) => {
  const made = {};
  const get = id => made[id] || (made[id] = { value: defaults[id] || "", checked: false, innerHTML: "", textContent: "", style: {}, classList: { add() {}, remove() {} }, scrollIntoView() {} });
  const heard = {};
  const fresh = vm.createContext({ ...ctx, document: { ...ctx.document, getElementById: get },
    location: { hash }, window: { ...ctx.window, addEventListener: (n, f) => { heard[n] = f; } },
    localStorage: { getItem: k => (k in shared ? shared[k] : null), setItem: (k, v) => { shared[k] = v; } } });
  vm.runInContext(block("data"), fresh);
  vm.runInContext(block("app") + "\n;this.api = { toggleItem, buildExport };", fresh);
  return { get, heard, api: fresh.api };
};
const shared = {};
assert(tab("#k17", shared).get("app").innerHTML.includes('id="item-k17"'), "the address opens its card, even one you cannot do yet");
for (const bad of ["#nothing", "#__proto__", ""]) tab(bad, shared);
const one = tab("", shared), two = tab("", shared);
two.api.toggleItem("k1");
one.heard.storage({ key: "sp_checked" });
one.api.toggleItem("k2");
assert.deepStrictEqual(Array.from(one.api.buildExport().checked).sort(), ["k1", "k2"], "a tick made in the other tab is not lost");

// ---- the address carries the card's full name, and a new tab keeps that card highlighted
const nameOf = vm.runInContext("cardSlug", ctx);
assert.strictEqual(nameOf("k4"), "underpass-key");
assert.strictEqual(nameOf("k17"), "projector-room-key");
const allSlugs = Array.from(vm.runInContext("ITEMS.map(i => cardSlug(i.id))", ctx));
assert.strictEqual(new Set(allSlugs).size, allSlugs.length, "no two cards share an address");
const opened = (hash, id) => (tab(hash, {}).get("app").innerHTML.match(new RegExp('class="item ([^"]*)" id="item-' + id + '"')) || [])[1];
assert((opened("#projector-room-key", "k17") || "").includes("target"), "opened by name and highlighted");
assert((opened("#k17", "k17") || "").includes("target"), "an older short link still works");
const kept = tab("#projector-room-key", {});
kept.api.toggleItem("k1");
assert(/class="item [^"]*target[^"]*" id="item-k17"/.test(kept.get("app").innerHTML), "the highlight survives a redraw");
assert(!/class="item [^"]*target/.test(tab("", {}).get("app").innerHTML), "nothing is highlighted on a normal visit");
const pushed = [];
ctx.history.pushState = (state, title, url) => pushed.push(url);
vm.runInContext('jumpTo("k4")', ctx);
assert.deepStrictEqual(pushed, ["#underpass-key"], "a jump on the page names the card too");

console.log("OK smoke");
