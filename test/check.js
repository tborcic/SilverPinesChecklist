// Data and syntax checks for index.html. Run: node test/check.js [--snapshot]
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const errors = [];
const fail = msg => errors.push(msg);
const block = id => {
  const m = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'));
  if (!m) { console.error('FAIL: no <script id="' + id + '"> block'); process.exit(1); }
  return m[1];
};
const ctx = {};
vm.createContext(ctx);
vm.runInContext(block("data") + "\n;this.D = { APP_VERSION, GEAR_ITEMS, ITEMS, CARD_TO_GEAR, LEGACY_STEP_KEYS, hashText, CODES: typeof CODES === 'undefined' ? [] : CODES };", ctx);
new vm.Script(block("app")); // syntax only
const { APP_VERSION, GEAR_ITEMS, ITEMS, CARD_TO_GEAR, LEGACY_STEP_KEYS, hashText } = ctx.D;

const PREFIX = { puzzle: "pz", key: "k", weapon: "w", map: "m", memento: "mm", shard: "sh", bag: "hb",
  coffee: "cf", quest: "q", boss: "bs", ending: "en" };
const gear = new Set(GEAR_ITEMS.map(g => g.id));
if (gear.size !== GEAR_ITEMS.length) fail("duplicate gear id");
const ids = new Set(), stepKeys = new Set();
if (!/^\d+\.\d+\.\d+$/.test(APP_VERSION)) fail("bad APP_VERSION");
for (const it of ITEMS) {
  if (ids.has(it.id)) fail("duplicate id " + it.id);
  ids.add(it.id);
  if (!PREFIX[it.type]) fail(it.id + ": unknown type " + it.type);
  else if (!new RegExp("^" + PREFIX[it.type] + "\\d+$").test(it.id)) fail(it.id + ": id does not match type");
  for (const k of ["area", "title", "req", "guide", "desc"]) if (typeof it[k] !== "string" || !it[k]) fail(it.id + ": missing " + k);
  if (/\[\[/.test(it.title + it.area + (it.missable || ""))) fail(it.id + ": markers in title, area or missable");
  for (const g of (it.requiresGear || []).flat()) if (!gear.has(g)) fail(it.id + ": unknown gear " + g);
  if (!it.steps || !it.steps.length) fail(it.id + ": no steps");
  else it.steps.forEach(s => stepKeys.add(it.id + "~" + hashText(s)));
  if (CARD_TO_GEAR[it.id] && (it.requiresGear || []).flat().includes(CARD_TO_GEAR[it.id])) fail(it.id + ": requires its own reward");
}
for (const g of GEAR_ITEMS) if (/\[\[/.test(g.label + (g.how || ""))) fail(g.id + ": spoiler marker in gear text");
const cardFor = Object.fromEntries(Object.entries(CARD_TO_GEAR).map(([c, g]) => [g, c]));
for (const [c, g] of Object.entries(CARD_TO_GEAR)) {
  if (!ids.has(c)) fail("CARD_TO_GEAR: unknown card " + c);
  if (!gear.has(g)) fail("CARD_TO_GEAR: unknown gear " + g);
}
// No card may depend on itself through the gear other cards give
const obtainable = new Set(GEAR_ITEMS.map(g => g.id).filter(g => !cardFor[g]));
let left = ITEMS.slice(), progress = true;
while (progress) {
  const ready = left.filter(i => (i.requiresGear || []).every(r => [].concat(r).some(g => obtainable.has(g))));
  progress = ready.length > 0;
  ready.forEach(i => CARD_TO_GEAR[i.id] && obtainable.add(CARD_TO_GEAR[i.id]));
  left = left.filter(i => !ready.includes(i));
}
if (left.length) fail("circular requirements: " + left.map(i => i.id).join(", "));
for (const target of Object.values(LEGACY_STEP_KEYS)) if (!stepKeys.has(target)) fail("stale legacy step key " + target);

const SNAP = path.join(__dirname, "step-keys.json");
const seen = fs.existsSync(SNAP) ? JSON.parse(fs.readFileSync(SNAP, "utf8")) : [];
for (const k of seen) if (!stepKeys.has(k) && !stepKeys.has(LEGACY_STEP_KEYS[k])) fail("step reworded without a legacy mapping: " + k);
if (process.argv.includes("--snapshot") && !errors.length) fs.writeFileSync(SNAP, JSON.stringify([...new Set([...seen, ...stepKeys])].sort()) + "\n");

// Every weapon, upgrade and tool in the guides' list has a card
const NAMES = ["Box Cutter", "Snub .38", "1911 Service Pistol", "W-500 Shotgun", "Double Barrel Shotgun", "The North Star", "Model 7 Rifle",
  "S-1 Carbine", "Swedish K SMG", "Nailgun", ".44 Magnum", "Blade", "Baseball Bat", "Pipe Bomb", "Switchblade", "Omega Rifle",
  "Six-Shot Cylinder", "Double Action Mechanism", "Extended Magazine (1911)", "Attachable Laser Sight", "Extended Magazine Tube", "Rifle Scope",
  "Compact Weapon Kit", "Pool Net", "Flashlight", "Crowbar", "Fireplace Tongs", "Manhole Cover Key", "Sledgehammer", "Crank Handle", "Shovel", "Wire Cutter"];
for (const n of NAMES) if (!ITEMS.some(i => i.type === "weapon" && i.title.startsWith(n))) fail("no card for " + n);

// Every gear item is obtainable from a card, except those a later batch adds
const LATER = new Set(["g_all_mementos", "g_all_maps", "g_all_bags", "g_all_coffee", "g_all_shards", "g_four_shards"]);
for (const g of GEAR_ITEMS) if (!cardFor[g.id] && !LATER.has(g.id)) fail("no card gives " + g.id);

// Codes and combinations must be inside spoiler markers
const CODES = ["1329", "89.0", "0441", "1893", "752", "4514", "3819", "10:07", "1467", "86.6", "532484", "OUT 2", "2311", "6671", "58883", "1715", "3100", "2367", "1525", "54399", "1972", "0002", "66666", "♠ ♥ ♣ ♦", "1C, 3A, 2A, 3C", "15, 7, 3, 10"];
for (const it of ITEMS) {
  const open = [it.desc, it.req, ...it.steps].join(" ").replace(/\[\[\?[^\]]+\]\]/g, "");
  for (const c of CODES) if (open.includes(c)) fail(it.id + ": code visible outside a spoiler: " + c);
}

// Puzzles and bosses are all listed, and boss cards never name the boss in the title
const count = t => ITEMS.filter(i => i.type === t).length;
if (count("puzzle") !== 33) fail("expected 33 puzzle cards, found " + count("puzzle"));
if (count("boss") !== 11) fail("expected 11 boss cards, found " + count("boss"));
for (const it of ITEMS.filter(i => i.type === "boss")) {
  if (!it.title.startsWith("Fight — ")) fail(it.id + ": boss titles name the place only");
  if (/sheriff'?s? boss|deputy|driver|tree|creature/i.test(it.title)) fail(it.id + ": boss title gives it away");
}
for (const [t, n] of Object.entries({ map: 11, bag: 9, coffee: 7, memento: 25, shard: 16, achievement: 0, ending: 3, quest: 9 })) if (count(t) !== n) fail("expected " + n + " " + t + " cards, found " + count(t));
// Gates that open an area must be required by the cards behind them
const needs = (id, g) => (ITEMS.find(i => i.id === id).requiresGear || []).includes(g) || fail(id + ": should need " + g);
needs("k7", "g_motel_gate");

// Audit and review fixes
const by = (t, title) => ITEMS.find(i => i.type === t && i.title.startsWith(title));
const id = i => ITEMS.find(x => x.id === i);
const has = (it, gears) => gears.forEach(g => { if (!(it.requiresGear || []).includes(g)) fail(it.id + " (" + it.title + "): should need " + g); });
for (const it of ITEMS) if ((it.requiresGear || []).some(g => g === "g_union_open" || g === "g_utility_key")) has(it, ["g_flashlight"]);
for (const it of ITEMS) if ((it.requiresGear || []).includes("g_ferry_key") && !["bs1", "mm3"].includes(it.id)) has(it, ["g_tunnel_won"]);
has(by("puzzle", "Union Basement Lockbox"), ["g_level3_key"]); has(by("key", "Gasoline"), ["g_level3_key"]);
has(by("key", "Tower Key"), ["g_stage_key"]); has(by("key", "Cyan"), ["g_manhole_key"]);
has(by("puzzle", "Metal Spikes"), ["g_sledgehammer"]); has(by("memento", "Red Driving Glove"), ["g_sledgehammer"]);
if (!by("puzzle", "Sheriff's Office Front Door").steps.join(" ").includes("second and fifth")) fail("sheriff door: radio buttons missing");
const sewerMap = by("map", "Sewer System");
if ((sewerMap.requiresGear || []).includes("g_sluice")) fail("sewer map is over-locked");
has(by("key", "Bowling Car Key"), ["g_sewer_key", "g_sledgehammer"]); has(by("memento", "Rusted Spur"), ["g_sewer_key"]);
has(by("key", "License Plate"), ["g_north_key"]);
for (const t of ["Rotary Dial"]) has(by("key", t), ["g_driver_won"]);
has(by("weapon", "Wire Cutter"), ["g_driver_won"]); has(by("puzzle", "Rotary Payphone"), ["g_driver_won"]);
for (const i of ["en1", "en2", "en3", "bs11", "mm25"]) has(id(i), ["g_tree_won"]);
has(id("bs11"), ["g_gold_ring"]);
for (const [t, g] of [["Cable Station Bell A", "g_deputy_won"], ["Cable Station Bell D", "g_4b_won"], ["Cable Station Bell E", "g_sheriff_won"], ["Cable Station Bell B", "g_church_won"], ["Statue Masks", "g_hall_won"]]) has(by("key", t), [g]);
has(by("puzzle", "Cremation"), ["g_coffin_open"]);
// Achievements were removed on request, with the boxes only they used
for (const g of ["g_four_shards","g_all_maps","g_all_bags","g_all_coffee","g_all_shards"]) if (gear.has(g)) fail(g + ": nothing needs this box any more");
const boat = by("quest", "Fix the Boat"); has(boat, ["g_ferry_key"]); if (boat.area !== "Downtown") fail("boat area");
for (const it of [by("key", "Pet Clinic Key"), id("cf6"), by("puzzle", "Pet Clinic Cat Cage"), id("en2"), id("hb9")]) if (!it.missable) fail(it.id + ": missable warning");
for (const it of [by("memento", "Cat Collar"), by("quest", "Free the Cat")]) has(it, ["g_union_open", "g_level3_key"]);
if (!by("memento", "Cat Collar").missable.includes("3C")) fail("cat collar: name apartment 3C");
for (const it of [by("weapon", "Switchblade"), by("weapon", "Omega Rifle")]) if (/Leave ending|Live ending/.test(it.req.replace(/\[\[\?[^\]]+\]\]/g, ""))) fail(it.id + ": ending named openly");
if (/Love/.test(by("puzzle", "Metal Spikes").steps.join(" ").replace(/\[\[\?[^\]]+\]\]/g, ""))) fail("tape label open");
if (GEAR_ITEMS.find(g => g.id === "g_gold_ring").label !== "Ring Box opened") fail("gear label spoils the box");
has(by("weapon", "Compact Weapon Kit"), ["g_backdoor_key"]); has(by("quest", "The Locked Ring Box"), ["g_pet_clinic_key"]);
has(by("quest", "Payphone Calls"), ["g_ferry_key"]); has(by("puzzle", "Town Hall Clock"), ["g_th_office_key"]);
if (!by("key", "Motel Room Key").steps.join(" ").includes("ferry landing")) fail("lighthouse location vague");
if (!/spares him/.test(id("en2").steps.join(" ")) || !/spares him/.test(id("en3").steps.join(" "))) fail("ending wording");
if (!/\.container \{[^}]*padding/.test(html)) fail("no side padding on phones");

// Neoseeker and VGTimes audit
for (const i of ["k27", "pz11", "k25", "k29"]) has(id(i), ["g_north_key"]);
for (const it of ITEMS) if (it.area === "Church Hill" && (it.requiresGear || []).includes("g_glass_shard")) has(it, ["g_crowbar"]);
has(id("k47"), ["g_sledgehammer"]); has(id("k35"), ["g_flashlight"]); has(id("mm21"), ["g_coffin_open"]); has(id("w28"), ["g_stage_key"]);
for (const i of ["pz4"]) has(id(i), ["g_grizzly_card"]);
for (const i of ["pz16", "mm8", "q5"]) has(id(i), ["g_glass_shard", "g_crowbar"]);

// All-pages audit: requirements the guides showed to be unnecessary
const lacks = (i, gears) => gears.forEach(g => { if ((id(i).requiresGear || []).includes(g)) fail(i + ": should not need " + g); });
lacks("mm9", ["g_cog", "g_crank", "g_sluice"]);
for (const i of ["m10", "k56", "hb8", "sh16"]) lacks(i, ["g_mt_exit"]);
for (const i of ["k31", "w13"]) lacks(i, ["g_crowbar"]);
lacks("k48", ["g_coffin_open"]); lacks("m5", ["g_utility_key", "g_union_open"]);

// New-game rewards stay locked until their ending is reached
has(id("w31"), ["g_ending1"]); has(id("w32"), ["g_ending3"]);
if (CARD_TO_GEAR.en1 !== "g_ending1" || CARD_TO_GEAR.en3 !== "g_ending3") fail("endings should give their gear");

// A reward behind a puzzle waits for the puzzle itself, not only for the way to it
for (const [puzzle, [gearId, cards]] of Object.entries({"pz2":["g_freezer",["k5"]],"pz4":["g_locker_code",["w4","pz5"]],"pz5":["g_room3_safe",["q1"]],"pz6":["g_shed_box",["k14"]],"pz7":["g_backlot",["w6"]],"pz8":["g_ammo_cage",["w7"]],"pz9":["g_bird_cage",["mm6"]],"pz11":["g_paint_safe",["k25"]],"pz12":["g_cell_open",["bs2"]],"pz14":["g_super_box",["k38","w15"]],"pz15":["g_union_box",["k40"]],"pz16":["g_cat_cage",["mm8","q5"]],"pz18":["g_clock",["mm19"]],"pz19":["g_statues",["k44"]],"pz21":["g_cremation",["k49"]],"pz22":["g_cube_gate",["k50","bs8"]],"pz23":["g_shack_crate",["w20"]],"pz26":["g_ship_hatch",["bs5","mm10","q4"]],"pz33":["g_spikes",["bs10"]]})) {
  if (CARD_TO_GEAR[puzzle] !== gearId) fail(puzzle + ": should give " + gearId);
  cards.forEach(c => has(id(c), [gearId]));
}
has(id("pz16"), ["g_union_open", "g_level3_key"]);

// Seen in game: the diner shed is too dark without a light
for (const i of ["pz6", "k14"]) has(id(i), ["g_flashlight"]);

// The codes list only repeats what its card says, and misses no number a puzzle hides
const LIST = ctx.D.CODES;
const plain = i => id(i).steps.join(" ").replace(/\[\[\?/g, "").replace(/\]\]/g, "");
if (LIST.length < 30) fail("codes list too short: " + LIST.length);
for (const c of LIST) {
  if (!ITEMS.some(i => i.id === c.card)) fail("code list: unknown card " + c.card);
  else if (!plain(c.card).includes(c.code)) fail(c.card + ": code list differs from the card: " + c.code);
  if ((c.where + " " + (c.note || "")).includes(c.code)) fail(c.card + ": code shown outside its spoiler");
}
// A door number, not something you enter
const NOT_LISTED = ["1329"];
for (const it of ITEMS) for (const step of it.steps)
  for (const m of step.matchAll(/\[\[\?([^\]]+)\]\]/g)) if (/\d{3}/.test(m[1]) && !NOT_LISTED.includes(m[1]) && !LIST.some(c => m[1].includes(c.code))) fail(it.id + ": not in the codes list: " + m[1]);

for (const c of LIST) if (c.area && !ITEMS.some(i => i.area === c.area)) fail(c.card + ": unknown area " + c.area);
if (!LIST.some(c => c.code === "1715" && c.area === "Sheriff's Office")) fail("the front door code belongs under the Sheriff's Office");
for (const i of ["pz17", "pz18"]) if (!/Only Bonus Action/.test(id(i).req)) fail(i + ": say that only one guide gives the answer");

// Ending 3 needs every memento, so each one is in the items panel beside the "All 25" box
for (const it of ITEMS.filter(i => i.type === "memento")) {
  const g = GEAR_ITEMS.find(x => x.id === CARD_TO_GEAR[it.id]);
  if (!g || g.group !== "Mementos") fail(it.id + ": not in the Mementos group of the items panel");
}
if (GEAR_ITEMS.find(g => g.id === "g_all_mementos").group !== "Mementos") fail("the All 25 box belongs with the mementos");

if (errors.length) { console.error("FAIL\n" + errors.join("\n")); process.exit(1); }
console.log("OK " + ITEMS.length + " cards, " + GEAR_ITEMS.length + " gear, v" + APP_VERSION);
