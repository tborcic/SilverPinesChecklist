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
vm.runInContext(block("app") + "\n;this.T = { toggleItem, toggleGear, setAllGear, toggleAllSteps, toggleUnlocks, reveal, onSpoilersChange, buildExport, applyImport, state: () => ({ checkedSet, ownedGearSet }) };", ctx);
const T = ctx.T;
const page = () => el("app").innerHTML + el("inventory-grid-container").innerHTML;
const render = () => vm.runInContext("render()", ctx);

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

el("owned-only-filter").checked = true; render();
assert(!page().includes('id="item-m1"'), "a card with a missing key is hidden by Items I Have On Me");
el("owned-only-filter").checked = false; render();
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
// Ticking every map ticks the collection box
T.applyImport({ app: "silver-pines-checklist" });
for (let n = 1; n <= 11; n++) T.toggleItem("m" + n);
assert(T.state().ownedGearSet.has("g_all_maps") && !T.state().ownedGearSet.has("g_all_bags"), "collection boxes tick themselves");

// "All of a kind" boxes follow their cards both ways, and bulk or manual ticks cannot force them
T.toggleItem("m1");
assert(!T.state().ownedGearSet.has("g_all_maps"), "unticking one map unticks the box");
T.toggleGear("g_all_bags");
assert(!T.state().ownedGearSet.has("g_all_bags"), "the box cannot be ticked by hand");
T.setAllGear(true);
assert(!T.state().ownedGearSet.has("g_all_bags"), "Check All does not fake a collection");
T.applyImport({ app: "silver-pines-checklist" });
for (let n = 1; n <= 4; n++) T.toggleItem("sh" + n);
assert(T.state().ownedGearSet.has("g_four_shards"), "four shards");

// Importing never switches spoilers on
el("show-spoilers").checked = false; T.onSpoilersChange();
T.applyImport({ app: "silver-pines-checklist", ui: { spoilers: true } });
assert(page().includes('class="spoiler"') || !el("app").innerHTML.includes("spoiled"), "import keeps your spoiler setting");

// A long Unlocks list starts folded, and stays open through a redraw once opened
T.applyImport({ app: "silver-pines-checklist" });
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
T.applyImport({ app: "silver-pines-checklist" });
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
const sections = [...el("app").innerHTML.matchAll(/class="section-title">\s*<span>([^<]+)</g)].map(m => m[1]);
assert.strictEqual(sections.indexOf("Ferry Office"), sections.indexOf("Crimson Bear Motel") + 1, "the ferry office follows the motel");
// An old save that ticked a puzzle gets its new item without re-ticking
T.applyImport({ app: "silver-pines-checklist", checked: ["pz4"] });
assert(T.state().ownedGearSet.has("g_locker_code"), "old ticks carry over");

console.log("OK smoke");
