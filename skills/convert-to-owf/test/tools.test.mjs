import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { readWorld, upgrade } from "openworld-core";
import { build, catalogHints, NOTE_LIMIT, trapKeys } from "../scripts/lib/build.mjs";
import { cellList, parseCells } from "../scripts/lib/cells.mjs";
import { mapSvg, mapsOf } from "../scripts/lib/draw.mjs";
import { loadPicture, savePng } from "../scripts/lib/picture.mjs";

const CLI = fileURLToPath(new URL("../scripts/owf.mjs", import.meta.url));
const WORLD = { format: "openworld", version: "0.19", world: { title: "Test", grid: { size: 5, unit: "ft" } } };
const room = (id, more = {}) => ({ id, type: "location", name: id, parent: "keep", ...more });
const KEEP = { id: "keep", type: "location", name: "Keep", access: "passages" };

/** a draft folder from { "file.yaml": data } */
function draft(files, world = WORLD) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "owf-draft-"));
  for (const [f, data] of Object.entries({ "world.yaml": world, ...files })) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), YAML.stringify(data));
  }
  return dir;
}
const two = (map, more = {}, world = WORLD) => draft({ "keep.yaml": KEEP, "a.yaml": room("hall"), "b.yaml": room("cell"), ...more, "maps/keep.yaml": { of: "keep", rooms: { hall: "1,1-3,3", cell: "4,1-5,3" }, ...map } }, world);
const DOOR = { doors: [{ id: "d", a: "hall", b: "cell", nature: "door" }] };
const get = (r, id) => r.world.objects.find((o) => o.id === id);

test("cells", () => {
  assert.deepEqual(parseCells("4,7 right"), { cells: [[4, 7]], side: "right" });
  assert.equal(parseCells("5,9-4,7").cells.length, 6);
  assert.throws(() => parseCells("4-7"), /is not a cell/);
  assert.equal(cellList(YAML.parse("[5,0-29,0, 5,1-5,10, 7,7]")).length, 25 + 10 + 1);
});

test("rooms from rectangles, a door in the middle of the wall they share", () => {
  const r = build(two({ doors: [{ id: "d", a: "hall", b: "cell", nature: "door" }] }));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(get(r, "hall").origin, { x: 1, y: 1 });
  assert.equal(get(r, "hall").shape, "...\n..A\n...\n");
  assert.equal(get(r, "cell").shape, "..\nA.\n..\n");
  const core = readWorld(r.world);
  assert.equal(core.direction(core.get("d"), "a"), "e");
});

test("rooms from a drawing in letters, an opening along the whole wall", () => {
  const dir = two({ rooms: undefined, plan: "HHHCC\nHHHCC\nHHH", letters: { H: "hall", C: "cell" }, doors: [{ id: "o", a: "hall", b: "cell", nature: "opening" }] });
  const r = build(dir);
  assert.deepEqual(r.errors, []);
  assert.equal(get(r, "hall").shape, "..A\n..A\n...\n");
});

test("a door at a given cell, and one whose ends are apart", () => {
  const r = build(two({
    rooms: { hall: "1,1-3,3", cell: ["4,1-5,3"], far: "9,1-9,2" },
    doors: [{ id: "d", a: "cell", b: "hall", nature: "door", at: "3,3 right" }, { id: "t", a: "cell", b: "far", nature: "tunnel", at: ["5,1 right", "9,1 left"] }],
  }, { "f.yaml": room("far") }));
  assert.deepEqual(r.errors, []);
  assert.equal(get(r, "cell").shape, ".B\n..\nA.\n");
  // the corner of a room one cell wide faces two ways: the direction is written
  assert.equal(get(r, "t").side_b.direction, "w");
});

test("north to the right: directions are true, sides are as drawn", () => {
  const r = build(two({ rooms: { hall: "0,0", cell: "1,0" }, doors: [{ id: "d", a: "hall", b: "cell", nature: "door" }, { id: "out", a: "hall", b: "yard", nature: "door", at: "0,0 up" }] }, {
    "keep.yaml": { ...KEEP, parent: "land", orientation: { up: "w" } }, "land.yaml": { id: "land", type: "location", name: "Land" },
    "yard.yaml": { id: "yard", type: "location", name: "Yard", parent: "land" },
  }));
  const core = readWorld(r.world);
  assert.equal(core.direction(core.get("d"), "a"), "n");
  assert.equal(get(r, "out").side_a.direction, "w");
  // its other end is on no map: seen from there, it is the other way round
  assert.equal(get(r, "out").side_b.direction, "e");
  assert.deepEqual(r.errors, []);
});

test("two doors on one cell of a corridor: both are drawn, in a list", () => {
  const r = build(two({
    rooms: { hall: "0,0-1,1", cell: "2,0-2,1", far: "3,0-4,1" },
    doors: [{ id: "d", a: "hall", b: "cell", nature: "door", at: "2,0 left" }, { id: "e", a: "cell", b: "far", nature: "door", at: "2,0 right" }],
  }, { "f.yaml": room("far") }));
  assert.deepEqual([r.errors, r.warnings, r.notes], [[], [], []]);
  assert.deepEqual(get(r, "cell").legend, { B: ["d", "e"] });
  assert.equal(readWorld(r.world).direction(readWorld(r.world).get("e"), "a"), "e");
});

test("levels, stairs marked on both, a thing and water on the plan", () => {
  const r = build(draft({
    "keep.yaml": { ...KEEP, levels: [{ key: "low", name: "Low" }, { key: "high", name: "High" }] },
    "a.yaml": room("hall", { contents: [{ id: "altar", type: "fixture", name: "Altar" }] }), "b.yaml": room("loft"),
    "s.yaml": { id: "s", type: "passage", nature: "stairs", a: "hall", b: "loft", side_a: { direction: "up" }, side_b: { direction: "down" } },
    "maps/low.yaml": { of: "keep", level: "low", rooms: { hall: "0,0-2,2" }, marks: [{ id: "s", at: "0,0" }, { id: "altar", at: "1,1" }], ground: [{ kind: "shallow-water", cells: ["2,0-2,2"] }] },
    "maps/high.yaml": { of: "keep", level: "high", rooms: { loft: "0,0-1,1" }, marks: [{ id: "s", at: "0,0" }] },
  }));
  assert.deepEqual(r.errors, []);
  assert.equal(get(r, "hall").shape, "A.~\n.a~\n..~\n");
  assert.deepEqual(get(r, "hall").terrain, { "~": "shallow-water" });
  assert.equal(get(r, "loft").level, "high");
});

test("a hex map with a village on two of its cells", () => {
  const r = build(draft({
    "keep.yaml": { id: "keep", type: "location", name: "Vale", bounded: false },
    "a.yaml": room("wood", { ground: "forest" }), "b.yaml": room("town", { site: "village" }), "c.yaml": room("moor"),
    "maps/vale.yaml": { of: "keep", hex: true, rooms: { wood: ["0,0-1,1"], town: ["2,1", "2,2"], moor: "0,2-1,2" } },
  }));
  assert.deepEqual(r.errors, []);
  assert.equal(get(r, "wood").shape, "..\n>..\n");
  assert.equal(get(r, "moor").shape, "..\n>\n");
  assert.equal(get(r, "town").footprint, ">.\n.\n");
  assert.ok(readWorld(r.world).neighbours("wood").some((n) => n.id === "moor"));
});

test("the village square itself, drawn with the houses on it", () => {
  const r = build(two({ rooms: { keep: "0,0-6,4", hall: "1,1-3,3" }, doors: [{ id: "d", a: "hall", b: "keep", nature: "door", at: "2,3 down" }] }, { "keep.yaml": { ...KEEP, access: "open" } }));
  assert.deepEqual(r.errors, []);
  assert.equal(get(r, "keep").origin, undefined);
  assert.equal(get(r, "keep").shape.split("\n").length, 6);
});

test("mistakes are named where they are", () => {
  const say = (map, more) => build(two(map, more)).errors.join("\n");
  assert.match(say({ rooms: { hall: "1,1-3,3", cell: "3,1-5,3" } }), /maps\/keep.yaml: cell 3,1 is in both hall and cell/);
  assert.match(say({ rooms: { hall: "1,1", ghost: "2,1" } }), /no location "ghost"/);
  assert.match(say({ doors: [{ id: "d", a: "hall", b: "cell", at: "1,1 up" }] }), /cell 1,0 is in no place/);
  assert.match(say({ doors: [{ id: "d", a: "hall", b: "cell", at: "3,1 east" }] }), /up, right, down, left/);
  assert.match(say({ rooms: { hall: "1,1", cell: "5,5" }, doors: [{ id: "d", a: "hall", b: "cell" }] }), /share no wall/);
  // one room misread: that alone is reported, with the likely cause
  assert.match(say({ rooms: { hall: [1, "1-3", 3, 7] }, doors: [{ id: "d", a: "hall", b: "cell" }] }), /^maps\/keep.yaml: rooms, hall: "1, 1-3, 3, 7" is not a list of cells.*$/);
  assert.match(say({ room: {} }), /"room" is not a key/);
  assert.match(say({ level: "x" }), /"x" is not a key of the levels/);
  assert.match(say({ marks: [{ id: "altar", at: "1,1" }] }, { "b.yaml": room("cell", { contents: [{ id: "altar", type: "fixture" }] }) }), /cell 1,1 is in hall, but altar is in cell/);
});

test("a place in pieces and a place on no map are noted; guesses are listed", () => {
  const r = build(two({ rooms: { hall: ["1,1", "3,3"] } }, { "b.yaml": room("cell", { ext: { converter: { source: "p. 4", check: "its size is a guess" } } }) }));
  assert.ok(r.notes.some((n) => n.includes("2 pieces")));
  assert.ok(r.notes.some((n) => n.includes("on no map") && n.includes("cell")));
  assert.deepEqual(r.checks, [{ id: "cell", name: "cell", source: "p. 4", check: "its size is a guess" }]);
});

test("a note over the limit is a warning naming the object and its length, not an error", () => {
  const long = "x".repeat(NOTE_LIMIT + 1), fine = "y".repeat(NOTE_LIMIT);
  const r = build(two(DOOR, { "a.yaml": room("hall", { notes: long }), "b.yaml": room("cell", { notes: fine }) }));
  assert.deepEqual(r.errors, []);
  const warned = r.warnings.filter((w) => w.includes("notes are"));
  assert.equal(warned.length, 1);
  assert.match(warned[0], new RegExp(`^hall: notes are ${NOTE_LIMIT + 1} characters, over ${NOTE_LIMIT}`));
});

test("the command line counts the notes over the limit", () => {
  const dir = fs.realpathSync(two(DOOR, { "a.yaml": room("hall", { notes: "z".repeat(NOTE_LIMIT + 5) }) }));
  const out = execFileSync(process.execPath, [CLI, "build", dir, "--out", path.join(dir, "w.owf")], { encoding: "utf8", cwd: dir });
  assert.match(out, /hall: notes are 505 characters/);
  assert.match(out, /Notes over 500 characters: 1\./);
});

const hintsWorld = () => ({ objects: [
  { id: "m1", type: "mob", name: "Guards", creatures: [{ name: "Guard", count: 2, catalog: "dnd5e:guard" }, { name: "Bruno (Bruno, 90 pv)" }] },
  { id: "n1", type: "npc", name: "Ada", catalog: "dnd5e:commoner" },
  { id: "n2", type: "npc", name: "Cob (commoner, 4 HP)" },
  { id: "l1", type: "loot", items: [{ name: "Plate +2", catalog: "dnd5e:armor-plus-2", ext: { dnd5e: { base: "plate armor" } } }, { name: "Scroll", catalog: "dnd5e:spell-scroll", rarity: "uncommon" }, { name: "Rope" }, { name: "Odd gem", ext: { dnd5e: { spell: "light" } } }] },
  { id: "s1", type: "service", offers: [{ name: "Ale", catalog: "dnd5e:ale" }, { name: "Bed" }] },
] });

test("catalog hints: what lacks one is counted, a profile in a name and a magic item with no rarity are warned", () => {
  const { missing, warnings } = catalogHints(hintsWorld());
  assert.deepEqual([missing.creatures, missing.npcs, missing.items], [1, 1, 3]);
  assert.deepEqual(missing.first, ["Bruno (Bruno, 90 pv)", "Cob (commoner, 4 HP)", "Rope", "Odd gem", "Bed"]);
  assert.equal(warnings.length, 4);
  assert.ok(warnings.some((w) => w.startsWith("m1: the name") && w.includes("90 pv")));
  assert.ok(warnings.some((w) => w.startsWith("n2: the name")));
  assert.ok(warnings.some((w) => w.startsWith("l1: Plate +2 is magic")));
  assert.ok(warnings.some((w) => w.startsWith("l1: Odd gem is magic")));
  assert.deepEqual(catalogHints({ objects: [{ id: "x", type: "npc", name: "Mia (age 30)", catalog: "dnd5e:noble" }] }).warnings, []);
});

test("an item whose name says it is magic needs a rarity", () => {
  const item = (name, more = {}) => ({ id: "l", type: "loot", items: [{ name, ...more }] });
  const warned = (name, more) => catalogHints({ objects: [item(name, more)] }).warnings.length;
  for (const n of ["Longsword +1", "Harnois +2", "Copper ewer, magical", "Aiguière de cuivre magique", "Gemme MAGIQUE du puits", "Espada mágica", "Magisches Horn", "Miecz magiczny"]) assert.equal(warned(n), 1, n);
  for (const n of ["Rope", "Magician's hat", "Tragic mask", "Ale 2+3 pints", "Rod of 10+ feet"]) assert.equal(warned(n), 0, n);
  assert.equal(warned("Longsword +1", { rarity: "uncommon" }), 0);
  assert.equal(warned("Sling bullet+1"), 1);
  for (const n of ["Non-magical sword", "Épée non magique", "Anti-magic cloak", "Nonmagical rope"]) assert.equal(warned(n), 0, n);
});

test("values of the wrong type are the validator's errors: catalogHints skips them and build does not throw", () => {
  const files = { "a.yaml": room("hall", { contents: [
    { id: "m", type: "mob", name: 7, creatures: [{ name: 7, catalog: 5 }] },
    { id: "n", type: "npc", name: { x: 1 }, catalog: 5 },
    { id: "l", type: "loot", items: [{ name: ["a"], catalog: 5, ext: 3 }, { name: "Ale", catalog: { a: 1 } }] },
    { id: "s", type: "service", offers: [{ name: 4, catalog: 6 }] },
  ] }) };
  let r;
  assert.doesNotThrow(() => { r = build(two(DOOR, files)); });
  assert.ok(r.errors.length > 0);
  assert.doesNotThrow(() => catalogHints({ objects: [{ id: "x", type: "mob", creatures: "wolf" }, { id: "y", type: "loot", items: 5 }, { id: "z", type: "loot", items: [null, 3] }] }));
});

test("an offer has no rarity, so a magic offer is not warned about", () => {
  const world = { objects: [{ id: "s", type: "service", offers: [{ name: "Longsword +1" }, { name: "Scroll", catalog: "dnd5e:spell-scroll" }] }] };
  assert.deepEqual(catalogHints(world).warnings, []);
  assert.equal(catalogHints(world).missing.items, 1);
});

test("build and the command line report missing catalog hints", () => {
  const files = { "a.yaml": room("hall", { contents: [{ id: "g", type: "mob", name: "Goblins", creatures: [{ name: "Goblin", count: 2 }], contents: [{ id: "g-loot", type: "loot", items: [{ name: "Cloak +1", catalog: "dnd5e:cloak-plus-1" }] }] }] }) };
  const r = build(two(DOOR, files));
  assert.deepEqual(r.errors, []);
  assert.deepEqual([r.noCatalog.creatures, r.noCatalog.npcs, r.noCatalog.items], [1, 0, 0]);
  assert.ok(r.warnings.some((w) => w.startsWith("g-loot: Cloak +1 is magic")));
  const dir = fs.realpathSync(two(DOOR, files));
  const out = execFileSync(process.execPath, [CLI, "build", dir, "--out", path.join(dir, "w.owf")], { encoding: "utf8", cwd: dir });
  assert.match(out, /Without a catalog hint: 1 creatures, 0 NPCs, 0 items/);
});

test("the command line: build, draw alone and over a picture, ruler", () => {
  const dir = fs.realpathSync(two({ picture: { file: "map.png", cell: 20, left: 10, top: 10 }, doors: [{ id: "d", a: "hall", b: "cell", nature: "door" }] }));
  const pic = path.join(dir, "maps", "map.png"), owf = path.join(dir, "w.owf");
  const before = process.cwd();
  process.chdir(dir);
  savePng('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect x="30" y="30" width="60" height="60" fill="#ccc"/></svg>', "maps/map.png", 200);
  process.chdir(before);
  const run = (...a) => execFileSync(process.execPath, [CLI, ...a], { encoding: "utf8", cwd: dir });
  assert.match(run("build", dir, "--out", owf), /2 locations have a floor plan/);
  for (const args of [["draw", owf, "--out", path.join(dir, "o1")], ["draw", owf, "--draft", dir, "--out", path.join(dir, "o2")]]) assert.ok(loadPicture(run(...args).trim()).w > 100);
  for (const more of [[], ["--cell", "20", "--left", "10", "--top", "10"], ["--cell", "20", "--hex", "--crop", "0,0,4,4"]]) assert.ok(loadPicture(run("ruler", pic, "--out", path.join(dir, "r.png"), ...more).trim()).w > 100);
});

test("the command line: a draft with errors is not written", () => {
  const dir = fs.realpathSync(two({ rooms: { ghost: "1,1" } }));
  const r = spawnSync(process.execPath, [CLI, "build", dir, "--out", path.join(dir, "w.owf")], { encoding: "utf8", cwd: dir });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Not written/);
  assert.ok(!fs.existsSync(path.join(dir, "w.owf")));
});

test("before 0.16 a thing gives way to a door, and is named", () => {
  const r = build(two({ doors: [{ id: "d", a: "hall", b: "cell", nature: "door" }], marks: [{ id: "altar", at: "3,2" }] }, { "a.yaml": room("hall", { contents: [{ id: "altar", type: "fixture" }] }) }, { ...WORLD, version: "0.15" }));
  assert.deepEqual(r.errors, []);
  assert.equal(get(r, "hall").shape, "...\n..A\n...\n");
  assert.match(r.notes.join(), /altar is not drawn/);
});

test("from 0.16 a thing joins a door in its cell, and the drawing shows both", () => {
  const r = build(two({ doors: [{ id: "d", a: "hall", b: "cell", nature: "door" }], marks: [{ id: "altar", at: "3,2" }] }, { "a.yaml": room("hall", { contents: [{ id: "altar", type: "fixture", name: "Altar" }] }) }));
  assert.deepEqual([r.errors, r.warnings, r.notes], [[], [], []]);
  assert.deepEqual(get(r, "hall").legend, { B: ["d", "altar"] });
  const svg = mapSvg(readWorld(r.world), mapsOf(readWorld(r.world))[0]);
  assert.equal(svg.match(/fill="#a40"\/>/g).length, 1);
  assert.match(svg, />Altar</);
  assert.doesNotMatch(svg, /d,altar/);
  assert.match(svg, /#06c/);
});

test("an opening partly on a shared cell has the plain letter and the list, and is drawn on both", () => {
  const r = corner([doorTo("d", "cell", "3,2-3,3 right"), doorTo("e", "yard", "2,3-3,3 down")]);
  assert.deepEqual([r.errors, r.warnings, r.notes], [[], [], []]);
  assert.deepEqual(get(r, "hall").legend, { A: "d", B: "e", C: ["d", "e"] });
  assert.equal(get(r, "hall").shape, "...\n..A\n.BC\n");
  const svg = mapSvg(readWorld(r.world), mapsOf(readWorld(r.world))[0]);
  assert.equal(svg.match(/stroke="#06c"/g).length, 8, "d and e on two cells at each end");
});

test("several objects in one file, and errors that name the file", () => {
  const dir = two({});
  fs.writeFileSync(path.join(dir, "a.yaml"), ["id: hall\ntype: location\nname: Hall\nparent: keep", "id: road\ntype: passage\nparent: keep\na: hall\nb: cell",
    'id: omens\ntype: encounter-table\nparent: hall\nname: Omens\ndie: d6\nentries: [{ range: one, text: A howl }, { range: "2", text: Rain }]'].join("\n---\n"));
  const errors = build(dir).errors.join("\n");
  assert.match(errors, /a\.yaml: passage road has a parent/);
  assert.match(errors, /a\.yaml: omens\.entries\.0\.range/);
  assert.doesNotMatch(errors, /entries\.1/);
  assert.doesNotMatch(errors, /unknown attribute "(id|type|name|entries)"/);
});

test("before 0.16 a thing gives way to an opening too, and an opening cannot go down", () => {
  const more = { "a.yaml": room("hall", { contents: [{ id: "pit", type: "trap" }] }) };
  const r = build(two({ doors: [{ id: "o", a: "hall", b: "cell", nature: "opening", at: "3,2 right" }], marks: [{ id: "pit", at: "3,2" }] }, more, { ...WORLD, version: "0.15" }));
  assert.deepEqual(get(r, "hall").legend, { A: "o" });
  assert.deepEqual([r.errors, r.warnings, r.notes.length], [[], ["version 0.15: this checker implements 0.19"], 1]);
  assert.match(build(two({ doors: [{ id: "o", a: "hall", b: "cell", nature: "opening", side_a: { direction: "down" } }] })).errors.join(), /make its nature "shaft"/);
});

const yard = { "y.yaml": room("yard") };
const corner = (doors, world = WORLD, marks = undefined, hall = room("hall")) => build(draft({ "keep.yaml": KEEP, "a.yaml": hall, "b.yaml": room("cell"), ...yard, "maps/keep.yaml": { of: "keep", rooms: { hall: "1,1-3,3", cell: "4,1-5,3", yard: "1,4-3,5" }, doors, marks } }, world));
const doorTo = (id, b, at) => ({ id, a: "hall", b, nature: "door", at });

test("two passages in one cell are a legend list, and the wall is open", () => {
  const r = corner([doorTo("d", "cell", "3,3 right"), doorTo("e", "yard", "3,3 down")]);
  assert.deepEqual([r.errors, r.warnings, r.notes], [[], [], []]);
  assert.deepEqual(get(r, "hall").legend, { B: ["d", "e"] });
  assert.equal(get(r, "hall").shape, "...\n...\n..B\n");
  const core = readWorld(r.world);
  assert.deepEqual([core.direction(core.get("d"), "a"), core.direction(core.get("e"), "a")], ["e", "s"]);
});

test("a list is reused for the same ids in every cell that holds them", () => {
  const strip = { "n.yaml": room("north"), "s.yaml": room("south") };
  const r = build(draft({ "keep.yaml": KEEP, "a.yaml": room("hall"), ...strip, "maps/keep.yaml": { of: "keep", rooms: { north: "1,1-3,1", hall: "1,2-3,2", south: "1,3-3,3" }, doors: [{ id: "d", a: "hall", b: "north", nature: "opening", at: "1,2-3,2 up" }, { id: "e", a: "hall", b: "south", nature: "opening", at: "1,2-3,2 down" }] } }));
  assert.deepEqual([r.errors, r.warnings, r.notes], [[], [], []]);
  assert.deepEqual(get(r, "hall").legend, { B: ["d", "e"] });
  assert.equal(get(r, "hall").shape, "BBB\n");
});

test("a thing marked on a cell that holds a list joins the list", () => {
  const hall = room("hall", { contents: [{ id: "pit", type: "trap" }] });
  const r = corner([doorTo("d", "cell", "3,3 right"), doorTo("e", "yard", "3,3 down")], WORLD, [{ id: "pit", at: "3,3" }], hall);
  assert.deepEqual([r.errors, r.warnings, r.notes], [[], [], []]);
  assert.deepEqual(get(r, "hall").legend, { C: ["d", "e", "pit"] });
  const svg = mapSvg(readWorld(r.world), mapsOf(readWorld(r.world))[0]);
  assert.equal(svg.match(/fill="#a40"\/>/g).length, 1);
  assert.doesNotMatch(svg, /d,e,pit/);
});

test("two passages on one side of a cell are not put in one list", () => {
  const r = corner([doorTo("d", "cell", "3,3 right"), doorTo("f", "cell", "3,3 right"), doorTo("g", "yard", "1,3 down")]);
  assert.deepEqual([r.errors, get(r, "hall").legend], [[], { A: "d", B: "g" }]);
  assert.deepEqual(r.notes.map((n) => /: (\S+) shares cell (\S+) /.exec(n).slice(1)), [["f", "3,3"], ["f", "4,3"]]);
  assert.equal(r.warnings.some((w) => /same side/.test(w)), false);
});

test("before 0.16 a passage in a taken cell is left out, with a note", () => {
  const r = corner([doorTo("d", "cell", "3,3 right"), doorTo("e", "yard", "3,3 down")], { ...WORLD, version: "0.15" });
  assert.deepEqual(get(r, "hall").legend, { A: "d" });
  assert.equal(r.notes.length, 1);
});

test("the example map of the guide builds", () => {
  const guide = fs.readFileSync(fileURLToPath(new URL("../references/maps.md", import.meta.url)), "utf8");
  const map = YAML.parse(/```yaml\n([\s\S]*?)```/.exec(guide)[1]);
  delete map.picture;
  const r = build(draft({
    "cave.yaml": { id: "cave", type: "location", name: "Cave", parent: "hillside", access: "passages", levels: [{ key: "cellar", name: "Cellar" }] },
    "out.yaml": { id: "hillside", type: "location", name: "Hillside" },
    "a.yaml": { ...room("guard-room"), parent: "cave" }, "b.yaml": { ...room("long-corridor"), parent: "cave" },
    "c.yaml": { ...room("fountain-hall", { contents: [{ id: "fountain", type: "fixture", name: "Fountain" }] }), parent: "cave" },
    "s.yaml": { id: "cellar-stairs", type: "passage", nature: "stairs", a: "long-corridor", b: "hillside", side_a: { direction: "down" }, side_b: { direction: "up" } },
    "maps/cave.yaml": map,
  }));
  assert.deepEqual(r.errors, []);
});

test("nothing is written outside the folder the command runs in", () => {
  const dir = fs.realpathSync(two({}, {})), away = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "owf-away-")));
  fs.symlinkSync(away, path.join(dir, "link"));
  fs.symlinkSync(path.join(away, "x.owf"), path.join(dir, "link.owf"));
  fs.writeFileSync(path.join(dir, "a.yaml"), YAML.stringify(room("hall")));
  fs.writeFileSync(path.join(dir, "maps", "keep.yaml"), YAML.stringify({ of: "keep", rooms: { hall: "1,1-3,3", cell: "4,1-5,3" }, doors: [{ id: "d", a: "hall", b: "cell", nature: "door" }] }));
  const run = (out) => spawnSync(process.execPath, [CLI, "build", dir, "--out", out], { encoding: "utf8", cwd: dir });
  assert.equal(run("ok/w.owf").status, 0);
  for (const out of ["../w.owf", path.join(away, "w.owf"), "link/w.owf", "link.owf", "w.yaml"]) assert.equal(run(out).status, 1, out);
  assert.deepEqual(fs.readdirSync(away), []);
});

test("a link inside the folder that points outside makes no folder outside", () => {
  const dir = fs.realpathSync(two({}, {})), away = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "owf-away-")));
  fs.symlinkSync(away, path.join(dir, "link"));
  fs.symlinkSync(path.join(away, "nowhere"), path.join(dir, "dangling"));
  const run = (out) => spawnSync(process.execPath, [CLI, "build", dir, "--out", out], { encoding: "utf8", cwd: dir });
  for (const out of ["link/new/deeper/w.owf", "dangling/w.owf", "dangling/a/w.owf"]) assert.equal(run(out).status, 1, out);
  assert.deepEqual(fs.readdirSync(away), []);
});

test("the travel example of the guide is read, and travel reaches the world as written", () => {
  const guide = fs.readFileSync(fileURLToPath(new URL("../references/objects.md", import.meta.url)), "utf8");
  const block = /```yaml\n( +id: road-encounters[\s\S]*?)\n +```/.exec(guide)[1];
  const table = YAML.parse(block.replace(/^ {2}/gm, ""));
  assert.deepEqual(table.travel, { hours: 4, chance: "1 in 6" });
  const r = build(draft({ "keep.yaml": KEEP, "t.yaml": { ...table, parent: "keep" } }));
  assert.deepEqual(get(r, "road-encounters").travel, { hours: 4, chance: "1 in 6" });
  assert.deepEqual(r.errors, []);
});

test("the catalog example of the guide builds, with no warning about hints or rarity", () => {
  const guide = fs.readFileSync(fileURLToPath(new URL("../references/objects.md", import.meta.url)), "utf8");
  const section = guide.slice(guide.indexOf("\n## Catalog hints"), guide.indexOf("\n## Light\n"));
  const [mob, npc] = YAML.parse(/```yaml\n([\s\S]*?)```/.exec(section)[1]);
  const r = build(draft({ "keep.yaml": KEEP, "m.yaml": { ...mob, parent: "keep" }, "n.yaml": { ...npc, parent: "keep" } }));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(get(r, "cave-mara").ext, { dnd5e: { hp: 90 } });
  assert.deepEqual([r.noCatalog.creatures, r.noCatalog.items], [0, 1]);
});

test("the light examples of the guide are read, and light reaches the world as written", () => {
  const guide = fs.readFileSync(fileURLToPath(new URL("../references/objects.md", import.meta.url)), "utf8");
  const section = guide.slice(guide.indexOf("\n## Light\n"), guide.indexOf("\n## What the source leaves blank"));
  const blocks = [...section.matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 2);
  const [village, cellar] = YAML.parseAllDocuments(blocks[0]).map((d) => d.toJS());
  const brazier = YAML.parse(blocks[1]);
  assert.equal(village.light, "daylight");
  assert.equal(cellar.light, "dark");
  assert.deepEqual(brazier.light, { source: "brazier" });
  const r = build(draft({
    "v.yaml": village, "c.yaml": cellar,
    "b.yaml": { ...brazier, parent: "hollowmere-cellar" },
  }));
  assert.equal(get(r, "hollowmere").light, "daylight");
  assert.equal(get(r, "hollowmere-cellar").light, "dark");
  assert.deepEqual(get(r, "guard-brazier").light, { source: "brazier" });
  assert.deepEqual(r.errors, []);
});

test("a place with light { night: dim } under a daylight parent builds with no error or warning", () => {
  const r = build(draft({
    "v.yaml": { id: "vale", type: "location", name: "Vale", light: "daylight" },
    "t.yaml": { id: "tavern", type: "location", name: "Tavern", parent: "vale", light: { night: "dim" } },
  }));
  assert.deepEqual(get(r, "tavern").light, { night: "dim" });
  assert.deepEqual([r.errors, r.warnings], [[], []]);
});

/** an .owf of version 0.16 with a mob and an NPC
 *  with no catalog hint, magic loot with no rarity, a trap with an odd key, and a note over the limit */
function oldWorld() {
  const files = { "a.yaml": room("hall", { notes: "z".repeat(NOTE_LIMIT + 5), contents: [
    { id: "pack", type: "mob", name: "Wolves", creatures: [{ name: "Wolf", count: 2 }] },
    { id: "ada", type: "npc", name: "Ada" },
    { id: "hoard", type: "loot", items: [{ name: "Plate +2", catalog: "dnd5e:armor-plus-2" }] },
    { id: "snare", type: "trap", name: "Snare", ext: { dnd5e: { hp: 5 } } },
  ] }) };
  const r = build(two(DOOR, files, { ...WORLD, version: "0.16" }));
  assert.deepEqual(r.errors, []);
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "owf-old-")));
  fs.writeFileSync(path.join(dir, "old.owf"), JSON.stringify(r.world));
  return { dir, world: r.world };
}

test("upgrade: an older world becomes a draft at 0.19, with its notes and gaps, and the file is untouched", () => {
  const { dir, world } = oldWorld();
  const before = fs.readFileSync(path.join(dir, "old.owf"), "utf8");
  const out = execFileSync(process.execPath, [CLI, "upgrade", "old.owf"], { encoding: "utf8", cwd: dir });
  assert.match(out, /version 0\.16 -> 0\.19; draft written to old-draft\//);
  assert.match(out, /Upgrade notes \(\d+\)/);
  assert.match(out, /catalog-creatures: Creatures with no catalog hint \(1\)\n {2}- pack: Wolf/);
  assert.match(out, /catalog-npcs: .*\n {2}- ada: Ada/);
  assert.match(out, /rarity: .*\n {2}- hoard: Plate \+2 is magic/);
  assert.match(out, /trap-keys: .*\n {2}- snare: ext\.dnd5e\.hp/);
  assert.match(out, /long-notes: .*\n {2}- hall: notes are 505/);
  assert.equal(fs.readFileSync(path.join(dir, "old.owf"), "utf8"), before);
  assert.ok(fs.existsSync(path.join(dir, "old-draft", "world.yaml")));
  assert.ok(!fs.existsSync(path.join(dir, "old-draft-story.yaml")));
  const built = execFileSync(process.execPath, [CLI, "build", "old-draft", "--out", "new.owf"], { encoding: "utf8", cwd: dir });
  assert.match(built, /Written: new\.owf/);
  const fresh = JSON.parse(fs.readFileSync(path.join(dir, "new.owf"), "utf8"));
  assert.equal(fresh.version, "0.19");
  // a world already current has no notes
  assert.doesNotMatch(execFileSync(process.execPath, [CLI, "upgrade", "new.owf"], { encoding: "utf8", cwd: dir }), /Upgrade notes/);
  assert.deepEqual(fresh.objects.map((o) => o.id).sort(), world.objects.map((o) => o.id).sort());
  assert.equal(fresh.objects.find((o) => o.id === "hall").shape, world.objects.find((o) => o.id === "hall").shape);
});

test("upgrade: the draft builds back to the upgraded world, every field and every object in its order", () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "owf-round-")));
  const old = { format: "openworld", version: "0.16", world: { title: "Round", grid: { size: 5, unit: "ft" } }, objects: [
    { id: "keep", type: "location", name: "Keep", access: "passages" },
    { id: "zed", type: "location", name: "Zed", parent: "keep", origin: { x: 1, y: 1 }, shape: "  A  \n . . \n   \n", legend: { A: ["d1", "d2"] }, ext: { x: { n: [1, { y: "z" }] } } },
    { id: "alpha", type: "location", name: "Alpha", parent: "keep", notes: "line one\nline two  " },
    { id: "tpl", type: "location", name: "Template", template: true, parent: "keep" },
    { id: "inst", type: "location", name: "Instance", parent: "keep", from: "tpl" },
    { id: "mid", type: "location", name: "Mid", parent: "keep" },
  ] };
  fs.writeFileSync(path.join(dir, "old.owf"), JSON.stringify(old));
  execFileSync(process.execPath, [CLI, "upgrade", "old.owf"], { encoding: "utf8", cwd: dir });
  const rebuilt = build(path.join(dir, "old-draft"));
  assert.deepEqual(rebuilt.world.objects, upgrade(old).world.objects);
  assert.deepEqual(rebuilt.world.objects.map((o) => o.id), old.objects.map((o) => o.id));
});

test("upgrade: a draft folder that exists is not written into, nor one outside the folder", () => {
  const { dir } = oldWorld();
  const run = (...a) => spawnSync(process.execPath, [CLI, "upgrade", "old.owf", ...a], { encoding: "utf8", cwd: dir });
  assert.equal(run().status, 0);
  const again = run();
  assert.equal(again.status, 1);
  assert.match(again.stderr, /old-draft is not empty/);
  assert.equal(run("--out", "../outside").status, 1);
});

test("upgrade: the story of a very old world is written beside the draft", () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "owf-story-")));
  const old = { format: "openworld", version: "0.6", world: { title: "Old", grid: { size: 5, unit: "ft" } }, objects: [{ id: "keep", type: "location", name: "Keep" }, { id: "q", type: "quest", name: "Find it" }] };
  fs.writeFileSync(path.join(dir, "old.owf"), JSON.stringify(old));
  const r = spawnSync(process.execPath, [CLI, "upgrade", "old.owf"], { encoding: "utf8", cwd: dir });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /The story of this old world was taken out of it: written to old-draft-story\.yaml/);
  assert.ok(fs.existsSync(path.join(dir, "old-draft-story.yaml")));
  assert.ok(!fs.existsSync(path.join(dir, "old-draft", "story.yaml")));
  // a story file that exists is not overwritten, and nothing else is written either
  fs.rmSync(path.join(dir, "old-draft"), { recursive: true });
  fs.writeFileSync(path.join(dir, "old-draft-story.yaml"), "mine\n");
  const again = spawnSync(process.execPath, [CLI, "upgrade", "old.owf"], { encoding: "utf8", cwd: dir });
  assert.equal(again.status, 1);
  assert.match(again.stderr, /old-draft-story\.yaml exists/);
  assert.equal(fs.readFileSync(path.join(dir, "old-draft-story.yaml"), "utf8"), "mine\n");
  assert.ok(!fs.existsSync(path.join(dir, "old-draft")));
});

const HERE = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));

test("the skill calls the package at its own exact version, and the plugin has the same one", () => {
  const pkg = JSON.parse(fs.readFileSync(HERE("package.json"), "utf8"));
  const plugin = JSON.parse(fs.readFileSync(HERE("../../.claude-plugin/plugin.json"), "utf8"));
  assert.equal(pkg.name, "openworld-converter");
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(plugin.version, pkg.version);
  const call = `npx --yes --ignore-scripts openworld-converter@${pkg.version}`;
  for (const f of ["SKILL.md", ...fs.readdirSync(HERE("references")).map((r) => `references/${r}`)]) {
    const text = fs.readFileSync(HERE(f), "utf8");
    for (const c of text.match(/openworld-converter@\S+/g) ?? []) assert.equal(c, `openworld-converter@${pkg.version}`, f);
    // every command of a code block is the whole call
    for (const line of text.match(/^(?:npx|owf|node)\b.*$/gm) ?? []) assert.ok(line.startsWith(`${call} `) || line === call, `${f}: ${line}`);
  }
  const skill = fs.readFileSync(HERE("SKILL.md"), "utf8");
  assert.ok(skill.includes(call), "SKILL.md gives the whole call");
  assert.ok(fs.readFileSync(HERE("README.md"), "utf8").includes(`\`${call} <ruler|build|draw|upgrade>`), "the README names that call");
});

test("the package ships its tools, README and licence, and its first released changelog entry is its version", () => {
  const pkg = JSON.parse(fs.readFileSync(HERE("package.json"), "utf8"));
  assert.equal(pkg.private, undefined);
  for (const f of ["scripts/owf.mjs", "README.md", "LICENSE", "CHANGELOG.md"]) assert.ok(fs.existsSync(HERE(f)), f);
  assert.equal(fs.readFileSync(HERE("LICENSE"), "utf8"), fs.readFileSync(HERE("../../LICENSE"), "utf8"));
  assert.equal(/^## (\d+\.\d+\.\d+)(?!\d| — unreleased)/m.exec(fs.readFileSync(HERE("CHANGELOG.md"), "utf8"))?.[1], pkg.version);
  for (const bin of Object.values(pkg.bin)) assert.ok(fs.existsSync(HERE(bin)), bin);
});

test("a trap's ext.dnd5e: right keys pass, odd ones are warned, wrong types do not crash", () => {
  const trap = (id, dnd5e, type = "trap") => ({ id, type, ext: { dnd5e } });
  const saved = (t) => ({ ...t, save: { skill: "Dexterity", dc: 15 } });
  const ok = [
    saved(trap("t-block", { damage: "4d10 bludgeoning", on_save: "half", ability: "dex" })),
    saved(trap("t-needle", { condition: "poisoned", ability: "con", on_save: "none" })),
    trap("t-mixed", { damage: ["2d6 fire", "1d6-1 piercing", "1d4+2 acid"], condition: ["prone", "restrained"] }),
    { id: "t-2024", type: "trap", save: { skill: "Dex", dc: 12 }, ext: { "dnd5e-2024": { damage: "1d8 cold", on_save: "half" } } },
    { id: "t-bare", type: "trap" },
    { id: "t-other", type: "trap", ext: { bfrpg: { damage: "1d6" } } },
    trap("not-a-trap", { damage: "lots" }, "fixture"),
  ];
  assert.deepEqual(trapKeys({ objects: ok }), []);
  const odd = (dnd5e) => trapKeys({ objects: [trap("t", dnd5e)] });
  assert.match(odd({ hp: 12 })[0], /^t: ext\.dnd5e\.hp is not a known key on a trap/);
  assert.match(odd({ on_save: "half" })[0], /on_save is given, but the trap has no save/);
  assert.match(trapKeys({ objects: [{ id: "u", type: "trap", save: { dc: 1 }, ext: { "dnd5e-2024": { damage: "lots", dmg: 1 } } }] })[0], /^u: ext\.dnd5e-2024\./);
  assert.equal(trapKeys({ objects: [{ id: "u", type: "trap", save: { dc: 1 }, ext: { "dnd5e-2024": { damage: "lots", dmg: 1 } } }] }).length, 2);
  assert.equal(odd({ dmg: "1d6 fire" }).length, 1);
  assert.match(odd({ dmg: "1d6 fire" })[0], /^t: ext\.dnd5e\.dmg is not a known key/);
  for (const damage of ["lots", "2d10", "2d10 Fire", "2d10 heat", "d10 fire", "2d10 fire fire", "2d10  fire", 7, [], ["1d4 fire", "oops"], { a: 1 }, null]) assert.match(odd({ damage })[0], /^t: ext\.dnd5e\.damage must be/, JSON.stringify(damage));
  for (const condition of ["Poisoned", "dazed", 3, [], ["prone", 1], null]) assert.match(odd({ condition })[0], /condition must be/, JSON.stringify(condition));
  for (const ability of ["Dex", "dexterity", ["dex"], 1, null]) assert.match(odd({ ability })[0], /ability must be/, JSON.stringify(ability));
  for (const on_save of ["full", "Half", true, null]) assert.match(odd({ on_save })[0], /on_save must be/, JSON.stringify(on_save));
  for (const bad of ["text", 5, null, [], true]) assert.equal(trapKeys({ objects: [{ id: "t", type: "trap", ext: { dnd5e: bad } }] }).length, 1);
  assert.deepEqual(trapKeys({ objects: [{ id: "t", type: "trap", ext: "text" }, { id: "u", type: "trap", ext: null }] }), []);
  assert.equal(odd({ damage: "1d6 fire", ability: "x", on_save: "y", extra: 1 }).length, 3);
});

test("build reports a trap's odd ext.dnd5e among the warnings", () => {
  const r = build(draft({ "w.yaml": { id: "vault", type: "location", name: "Vault", contents: [{ id: "vault-trap", type: "trap", trigger: "a step", effect: "A block falls.", ext: { dnd5e: { damage: "lots" } } }] } }));
  assert.ok(r.warnings.some((w) => w.startsWith("vault-trap: ext.dnd5e.damage must be")), r.warnings.join("\n"));
});

test("the ext.dnd5e trap examples of the guide are read with no warning", () => {
  const guide = fs.readFileSync(fileURLToPath(new URL("../references/objects.md", import.meta.url)), "utf8");
  const section = guide.slice(guide.indexOf("\n## D&D 5e data"), guide.indexOf("\n## Light\n"));
  const traps = YAML.parse(/```yaml\n([\s\S]*?)```/.exec(section)[1]);
  assert.equal(traps.length, 2);
  assert.deepEqual(trapKeys({ objects: traps }), []);
  const r = build(draft({ "keep.yaml": KEEP, "t1.yaml": { ...traps[0], parent: "keep" }, "t2.yaml": { ...traps[1], parent: "keep" } }));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});
