// A draft folder -> one OWF world. The draft is an OWF YAML folder (SPEC §14.2) whose places have no
// floor plans, plus maps/*.yaml, which say where the places are. This cuts each map into shapes.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { DMShape, liftFolder, older, readWorld } from "openworld-core";
import { validate } from "openworld-validator";
import { cellList, key } from "./cells.mjs";
import { doorEnds } from "./doors.mjs";
import { Plan } from "./plan.mjs";

const PASSAGE_LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞ"];
const OBJECT_LETTERS = [..."abcdefghijklmnopqrstuvwxyzàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþ"];
const GROUND_LETTERS = [..."~=:;,%+*^!?$&@"];

function yamlFiles(dir) {
  return fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".yaml"))
    .map((f) => f.split(path.sep).join("/")).sort((a, b) => (a < b ? -1 : 1));
}

/** reads the folder -> { files: [{ path, data }], maps: [{ name, data }], errors }. A file may hold
 *  several objects, separated by lines of "---". */
export function readDraft(dir) {
  const files = [], maps = [], errors = [];
  for (const f of yamlFiles(dir)) {
    const docs = YAML.parseAllDocuments(fs.readFileSync(path.join(dir, f), "utf8"));
    const bad = docs.flatMap((d) => d.errors);
    if (bad.length) { errors.push(...bad.map((e) => `${f}: ${e.message}`)); continue; }
    const data = docs.map((d) => d.toJS()).filter((d) => d !== null);
    if (f.startsWith("maps/")) maps.push({ name: f, data: data[0] ?? {} });
    else files.push(...data.map((d) => ({ path: f, data: d })));
  }
  return { files, maps, errors };
}

/** what is drawn on the plan of each place: letters for its passages and things, kinds of ground */
class Sheet {
  constructor() { this.cells = new Map(); this.legend = {}; this.terrain = {}; }

  letter(pool, table, value) {
    const known = Object.keys(table).find((c) => table[c] === value);
    if (known) return known;
    const c = pool.find((l) => !this.legend[l] && !this.terrain[l]);
    if (!c) throw new Error(`more things on one plan than there are letters for (${value})`);
    table[c] = value;
    return c;
  }

  put(cells, pool, table, value) {
    const c = this.letter(pool, table, value);
    for (const [x, y] of cells) this.cells.set(key(x, y), c);
  }

  /** the letter of a legend list of these ids (SPEC §8.2, from 0.16): one that already stands for the
   *  same ids, else a free one */
  listLetter(pool, ids) {
    const same = (v) => Array.isArray(v) && v.length === ids.length && ids.every((i) => v.includes(i));
    const known = Object.keys(this.legend).find((c) => same(this.legend[c]));
    if (known) return known;
    const c = pool.find((l) => !this.legend[l] && !this.terrain[l]);
    if (!c) throw new Error(`more things on one plan than there are letters for (${ids.join(", ")})`);
    this.legend[c] = ids;
    return c;
  }

  /** what stands in a cell, as a list of ids */
  idsAt(x, y) {
    return [this.legend[this.cells.get(key(x, y))] ?? []].flat();
  }

  /** drops the letters that something else has covered entirely */
  tidy() {
    const drawn = new Set(this.cells.values());
    for (const t of [this.legend, this.terrain]) for (const c of Object.keys(t)) if (!drawn.has(c)) delete t[c];
  }
}

class MapCutter {
  constructor(world, plan, notes) {
    Object.assign(this, { world, plan, notes });
    this.byId = new Map(world.objects.map((o) => [o.id, o]));
    this.sheets = new Map(plan.places.map((id) => [id, new Sheet()]));
    this.taken = new Set(); // cells that already hold a passage or a thing
    this.sides = []; // [{ passage, end, side }]: where the map puts each end, as drawn
    this.faces = new Map(); // cell -> the sides, as drawn, that its passages are on
  }

  problem(text) { this.plan.problems.add(text); }

  run() {
    this.checkPlaces();
    this.ground();
    // the given positions come first, so that the doors left to the middle of a wall avoid them
    const { doors = [], marks = [] } = this.plan.map;
    const isPassage = (m) => this.byId.get(m.id)?.type === "passage";
    const mark = (m) => this.plan.attempt(`marks, ${m.id}`, () => this.mark(m));
    // a thing gives way to a passage: without its cell, a way out is drawn as a wall
    const door = (d) => this.plan.attempt(`doors, ${d.id ?? `${d.a} to ${d.b}`}`, () => this.door(d));
    marks.filter(isPassage).forEach(mark);
    for (const d of [...doors.filter((o) => o.at), ...doors.filter((o) => !o.at)]) door(d);
    marks.filter((m) => !isPassage(m)).forEach(mark);
    for (const id of this.plan.places) if (this.byId.has(id)) this.cut(id);
  }

  checkPlaces() {
    const { of, level } = this.plan.map;
    const parent = this.byId.get(of);
    if (of && !parent) this.problem(`of: no object "${of}"`);
    if (level && !parent?.levels?.some((l) => l.key === level)) this.problem(`level: "${level}" is not a key of the levels of ${of}`);
    for (const id of this.plan.places) {
      const o = this.byId.get(id);
      if (!o) { this.problem(`no location "${id}": write its YAML file, or correct the id on the map`); continue; }
      if (id !== of && this.mapOf(o) !== of) this.problem(`${id} has the parent "${o.parent}", not "${of}"`);
      const n = this.plan.pieces(id);
      if (n.length > 1) this.notes.push(`${this.plan.name}: ${id} is in ${n.length} pieces (cells ${n.map((p) => p[0]).join("; ")} start them): is a cell misread?`);
    }
  }

  mapOf(o) {
    let p = this.byId.get(o.parent);
    while (p?.group) p = this.byId.get(p.parent);
    return p?.id;
  }

  ground() {
    for (const g of this.plan.map.ground ?? []) this.plan.attempt(`ground, ${g.kind}`, () => {
      for (const [x, y] of cellList(g.cells)) {
        const id = this.plan.at(x, y);
        if (id) this.sheets.get(id).put([[x, y]], GROUND_LETTERS, this.sheets.get(id).terrain, g.kind);
      }
    });
  }

  /** one end of a passage, or a thing, on the plan of the place its cells are in */
  place(id, spot, pool) {
    if (spot.cells.some(([x, y]) => this.taken.has(key(x, y)))) return false;
    const sheet = this.sheets.get(spot.id);
    sheet.put(spot.cells, pool, sheet.legend, id);
    spot.cells.forEach(([x, y]) => this.taken.add(key(x, y)));
    return true;
  }

  /** something in a cell that holds something already: from 0.16 both stand in it, as a legend list.
   *  Not when two passages of the list would be on one side of the cell (validator warning 10): the
   *  side is the one the map gives, so a passage marked without a side is not compared. */
  share(id, spot) {
    if (older(this.world.version, "0.16")) return false;
    const sheet = this.sheets.get(spot.id), passage = this.byId.get(id)?.type === "passage";
    const [pool, letters] = passage ? [PASSAGE_LETTERS, PASSAGE_LETTERS] : [OBJECT_LETTERS, PASSAGE_LETTERS];
    const cells = spot.cells.filter(([x, y]) => this.taken.has(key(x, y)));
    if (cells.some(([x, y]) => sheet.idsAt(x, y).includes(id) || (passage && spot.side && this.faces.get(key(x, y))?.includes(spot.side)))) return false;
    for (const [x, y] of spot.cells) if (!this.taken.has(key(x, y))) { sheet.put([[x, y]], pool, sheet.legend, id); this.taken.add(key(x, y)); }
    for (const [x, y] of cells) {
      const ids = [...sheet.idsAt(x, y), id];
      sheet.cells.set(key(x, y), sheet.listLetter(ids.some((i) => this.byId.get(i)?.type === "passage") ? letters : OBJECT_LETTERS, ids));
    }
    return true;
  }

  passageEnd(p, spot) {
    const end = p.a === spot.id ? "a" : "b";
    if (p.nature === "opening" && ["up", "down"].includes(p[`side_${end}`]?.direction)) throw new Error(`${p.id} goes ${p[`side_${end}`].direction}: an opening is in a wall, so make its nature "shaft", "trapdoor", "ladder" or "stairs"`);
    if (p[end] !== spot.id) throw new Error(`cell ${key(...spot.cells[0])} is in ${spot.id}, which is not an end of ${p.id} (${p.a}, ${p.b})`);
    if (!this.place(p.id, spot, PASSAGE_LETTERS) && !this.share(p.id, spot)) this.notes.push(`${this.plan.name}: ${p.id} shares cell ${key(...spot.cells[0])} with something else, so it is listed as an exit of ${spot.id} but its wall there is drawn closed: move one of the two, if the map allows it`);
    else if (spot.side) for (const [x, y] of spot.cells) this.faces.set(key(x, y), [...(this.faces.get(key(x, y)) ?? []), spot.side]);
    if (spot.side) this.sides.push({ passage: p, end, side: spot.side });
  }

  door({ at, ...d }) {
    const p = this.byId.get(d.id);
    for (const spot of doorEnds(this.plan, { ...d, at }, this.taken)) this.passageEnd(p, spot);
  }

  mark({ id, at }) {
    const o = this.byId.get(id);
    if (!o) throw new Error(`no object "${id}"`);
    const spot = this.plan.spot(at);
    if (o.type === "passage") { this.passageEnd(o, spot); return; }
    let holder = o;
    while (holder && holder.type !== "location") holder = this.byId.get(holder.parent);
    if (holder?.id !== spot.id) throw new Error(`cell ${key(...spot.cells[0])} is in ${spot.id}, but ${id} is in ${holder?.id ?? "nothing"}`);
    if (!this.place(id, spot, OBJECT_LETTERS) && !this.share(id, spot)) this.notes.push(`${this.plan.name}: ${id} is not drawn, as a door or another thing holds cell ${at}: mark it on a cell beside it`);
  }

  cut(id) {
    const o = this.byId.get(id), cells = this.plan.cellsOf(id), whole = id === this.plan.map.of;
    const site = !!o.site && !whole;
    const sheet = site ? new Sheet() : this.sheets.get(id);
    sheet.tidy();
    const x0 = whole ? 0 : Math.min(...cells.map((c) => c[0])), y0 = whole ? 0 : Math.min(...cells.map((c) => c[1]));
    const rows = this.rows(cells, sheet, x0, y0);
    if (!whole) {
      o.origin = { x: x0, y: y0 };
      if (this.plan.map.level) o.level = this.plan.map.level;
    }
    if (site) { if (cells.length > 1) o.footprint = rows; return; }
    o.shape = rows;
    if (Object.keys(sheet.legend).length) o.legend = sheet.legend;
    if (Object.keys(sheet.terrain).length) o.terrain = sheet.terrain;
  }

  rows(cells, sheet, x0, y0) {
    const h = Math.max(...cells.map((c) => c[1])) - y0 + 1;
    const rows = Array.from({ length: h }, () => []);
    for (const [x, y] of cells) rows[y - y0][x - x0] = sheet.cells.get(key(x, y)) ?? ".";
    const lines = rows.map((r, i) => {
      const line = Array.from(r, (c) => c ?? " ").join("");
      return this.plan.grid.shifted(y0 + i) && line ? `>${line}` : line;
    });
    // a hex shape on one plain row has no marked row to tell it from a square one
    if (this.plan.map.hex && !lines.some((l) => l.startsWith(">"))) lines.push(">");
    return `${lines.join("\n")}\n`;
  }
}

const OPPOSITE = { n: "s", ne: "sw", e: "w", se: "nw", s: "n", sw: "ne", w: "e", nw: "se", up: "down", down: "up", in: "out", out: "in" };

/** writes the directions a reader could not work out from the plans (SPEC §9.3): as the map shows
 *  them, and for an end on no map, such as the street outside, opposite to the one that is */
function writeDirections(world, sides) {
  const core = readWorld(world);
  const missing = (p, end) => !p[`side_${end}`]?.direction && !core.derive(core.get(p.id), end).direction;
  const write = (p, end, direction) => { p[`side_${end}`] = { direction, ...p[`side_${end}`] }; };
  for (const { passage: p, end, side } of sides)
    if (missing(p, end)) write(p, end, DMShape.toCompass(side, core.inherit(p[end], "orientation")?.up));
  for (const p of new Set(sides.map((s) => s.passage))) for (const [end, other] of [["a", "b"], ["b", "a"]]) {
    const there = p[`side_${other}`]?.direction ?? core.derive(core.get(p.id), other).direction;
    if (there && missing(p, end)) write(p, end, OPPOSITE[there]);
  }
}

/** the longest a DM note should be, in characters: a summary for the table, not the book's text */
export const NOTE_LIMIT = 500;

/** a warning for each note over NOTE_LIMIT, with the id and the length */
export function longNotes(world) {
  return world.objects.filter((o) => typeof o.notes === "string" && o.notes.length > NOTE_LIMIT)
    .map((o) => `${o.id}: notes are ${o.notes.length} characters, over ${NOTE_LIMIT}: summarise, and move details into objects`);
}

/** hit points in a name's brackets: "(Bruno, 90 pv)", "(goblin, 7 HP)". The text of each pair of brackets
 *  is taken first, then looked at, so no pattern has to search across it. */
const BRACKETS = /\(([^()]*)\)/g;
const HIT_POINTS = /\d\s?(?:hp|pv)\b/i;
const profileInName = (name) => [...name.matchAll(BRACKETS)].some((m) => HIT_POINTS.test(m[1]));
/** a generic catalog entry: the slug ends in plus-<n> or is spell-scroll */
const PLUS_SLUG = /(?:^|-)plus-\d+$/;
const isGeneric = (catalog) => {
  if (typeof catalog !== "string") return false;
  const slug = catalog.slice(catalog.indexOf(":") + 1);
  return PLUS_SLUG.test(slug) || slug === "spell-scroll";
};
/** a name that says it is magic: "+2", or a word for magic (whole word, accents and case ignored), but
 *  not "non-magical" or "anti-magic" */
const NOT_MAGIC = /\b(?:non|anti)[\s-]?magi\w*/gi;
const MAGIC_NAME = /(?<!\d)\+\d|\b(?:magic(?:al)?|magiques?|magic[oa]s?|magisch\w*|magiczn\w*)\b/i;
const plain = (t) => t.normalize("NFD").replace(/\p{M}/gu, "");
const saysMagic = (name) => MAGIC_NAME.test(plain(name).replace(NOT_MAGIC, ""));
/** at most this many names are listed for what has no catalog hint */
const FIRST_NAMES = 5;

/** the entries of a loot's items and of a service's offers; only items have a rarity */
const itemsOf = (o) => [o.type === "loot" ? o.items : [], o.type === "service" ? o.offers : []].flatMap((v) => (Array.isArray(v) ? v : [])).filter((e) => e && typeof e === "object");

/** catalog hints and clean names: { missing: { creatures, npcs, items, first (some names), list ({ kind, id, name }) }, warnings, profiles, rarity }.
 *  Missing hints are only counted (a nudge: a mundane item or a plain NPC needs none); a profile in a
 *  name, and a magic item built on a generic entry with no rarity, are warnings of their own. */
export function catalogHints(world) {
  const missing = { creatures: 0, npcs: 0, items: 0, first: [], list: [] }, warnings = [], profiles = [], rarity = [];
  // a value of the wrong type is the validator's error to report: here it is skipped, not read
  const lack = (kind, name, id) => { missing[kind]++; missing.list.push({ kind, id, name: typeof name === "string" ? name : id }); if (missing.first.length < FIRST_NAMES) missing.first.push(typeof name === "string" ? name : id); };
  const list = (v) => (Array.isArray(v) ? v : []).filter((e) => e && typeof e === "object");
  for (const o of world.objects) {
    const named = o.type === "mob" || o.type === "npc" ? [o.name, ...list(o.creatures).map((c) => c.name)] : [];
    for (const n of named) if (typeof n === "string" && profileInName(n)) profiles.push(`${o.id}: the name "${n}" carries a profile or hit points: keep the name alone, with catalog and ext.<system>.hp`);
    if (o.type === "npc" && !o.catalog) lack("npcs", o.name, o.id);
    for (const c of o.type === "mob" ? list(o.creatures) : []) if (!c.catalog) lack("creatures", c.name, o.id);
    for (const i of itemsOf(o)) {
      if (!i.catalog) lack("items", i.name, o.id);
      if (o.type !== "loot") continue;
      const generic = isGeneric(i.catalog) || Object.values(i.ext && typeof i.ext === "object" ? i.ext : {}).some((x) => x && typeof x === "object" && (x.base || x.spell));
      const says = typeof i.name === "string" && saysMagic(i.name);
      if ((generic || says) && !i.rarity) rarity.push(`${o.id}: ${typeof i.name === "string" ? i.name : "an item"} is magic (${generic ? "generic entry, base or spell" : "its name says so"}) but has no rarity`);
    }
  }
  return { missing, warnings: [...profiles, ...rarity], profiles, rarity };
}

/** the keys a trap's ext.dnd5e may carry (references/objects.md, "D&D 5e data in ext.dnd5e") */
const DAMAGE_TYPES = new Set(["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]);
const CONDITIONS = new Set(["blinded", "charmed", "deafened", "exhaustion", "frightened", "grappled", "incapacitated", "invisible", "paralyzed", "petrified", "poisoned", "prone", "restrained", "stunned", "unconscious"]);
const ABILITIES = new Set(["str", "dex", "con", "int", "wis", "cha"]);
const TRAP_KEYS = new Set(["damage", "on_save", "condition", "ability"]);
/** the namespace of a 5e world: dnd5e for the 2014 rules, dnd5e-2024 for the 2024 rules (SPEC 16.2) */
const NAMESPACES = ["dnd5e", "dnd5e-2024"];
/** "2d10 bludgeoning", "1d4+2 poison", "1d6-1 fire": dice, one space, a damage type (split on the space, so no pattern is ambiguous) */
const DICE = /^\d{1,3}d\d{1,3}(?:[+-]\d{1,3})?$/;
const validDamage = (v) => {
  if (typeof v !== "string") return false;
  const parts = v.split(" ");
  return parts.length === 2 && DICE.test(parts[0]) && DAMAGE_TYPES.has(parts[1]);
};
const eachOf = (v) => (Array.isArray(v) ? v : [v]);

/** a warning for each odd value in a trap's ext.dnd5e or ext["dnd5e-2024"]: unknown key (hp is for creatures),
 *  damage that is not "<dice> <type>", an unknown condition or ability, on_save other than half or none, or
 *  on_save on a trap with no save. A value of the wrong type is warned, not read. */
export function trapKeys(world) {
  const warnings = [];
  for (const o of world.objects) {
    if (o.type !== "trap" || !o.ext || typeof o.ext !== "object") continue;
    for (const ns of NAMESPACES) {
      const d = o.ext[ns];
      if (d === undefined) continue;
      if (!d || typeof d !== "object" || Array.isArray(d)) { warnings.push(`${o.id}: ext.${ns} is not a map of keys`); continue; }
      const warn = (text) => warnings.push(`${o.id}: ext.${ns}.${text}`);
      for (const k of Object.keys(d)) if (!TRAP_KEYS.has(k)) warn(`${k} is not a known key on a trap (damage, on_save, condition, ability)`);
      if ("damage" in d && !(eachOf(d.damage).length > 0 && eachOf(d.damage).every(validDamage))) warn(`damage must be "<NdM[+K or -K]> <damage type>" (English, lowercase), or a list of those`);
      if ("condition" in d && !(eachOf(d.condition).length > 0 && eachOf(d.condition).every((c) => typeof c === "string" && CONDITIONS.has(c)))) warn("condition must be a 5e condition in English, lowercase, or a list of them");
      if ("ability" in d && !(typeof d.ability === "string" && ABILITIES.has(d.ability))) warn("ability must be str, dex, con, int, wis or cha");
      if ("on_save" in d && d.on_save !== "half" && d.on_save !== "none") warn("on_save must be half or none");
      else if ("on_save" in d && !o.save) warn("on_save is given, but the trap has no save");
    }
  }
  return warnings;
}

/** every guess and source the author noted, for the report */
function checksOf(world) {
  return world.objects.filter((o) => o.ext?.converter?.check).map((o) => ({ id: o.id, name: o.name ?? o.id, source: o.ext.converter.source, check: o.ext.converter.check }));
}

const unplaced = (world, plans) => {
  const drawn = new Set(plans.flatMap((p) => p.places)), of = new Set(plans.map((p) => p.map.of));
  return world.objects.filter((o) => o.type === "location" && !o.template && !o.group && of.has(o.parent) && !drawn.has(o.id)).map((o) => o.id);
};

function doorFiles(maps) {
  return maps.flatMap((m) => (m.data.doors ?? []).map(({ at, ...d }) => ({ path: m.name, data: { id: d.id, type: "passage", ...d } })));
}

/** the validator's errors, each with the file to correct. An object with a wrong value is also told
 *  that its right attributes are unknown; those lines go, as they would only mislead. */
function readable(errors, files) {
  const file = new Map();
  const walk = (o, f) => { if (o?.id) file.set(o.id, f); for (const c of [o?.contents ?? []].flat()) walk(c, f); };
  for (const f of files) walk(f.data, f.path);
  const subject = (e) => /^(?:schema: )?(?:(?:passage|location|template) )?([a-z0-9-]+)/.exec(e)?.[1];
  const unknown = (e) => e.startsWith("schema: ") && e.includes(": unknown attribute ");
  const wrong = new Set(errors.filter((e) => e.startsWith("schema: ") && !unknown(e)).map(subject));
  return errors.filter((e) => !unknown(e) || !wrong.has(subject(e))).map((e) => (file.has(subject(e)) ? `${file.get(subject(e))}: ${e.replace(/^schema: /, "")}` : e));
}

/** a draft folder -> { world, errors, warnings, longNotes (how many warnings are about notes), noCatalog ({ creatures, npcs, items, first }), notes, checks, plans } */
export function build(dir) {
  const draft = readDraft(dir);
  const doors = doorFiles(draft.maps);
  const errors = [...draft.errors], notes = [], sides = [], files = [...draft.files, ...doors];
  const { world, problems } = liftFolder(files);
  for (const o of world?.objects ?? []) for (const e of [o.entries ?? []].flat()) if (/^\d+$/.test(e?.range)) e.range = Number(e.range);
  errors.push(...problems);
  if (!world) return { world: null, errors, warnings: [], notes, checks: [], plans: [] };
  const plans = draft.maps.map((m) => new Plan(m.name, m.data));
  if (plans.some((p) => p.unread)) {
    for (const plan of plans) errors.push(...[...plan.problems].map((p) => `${plan.name}: ${p}`));
    return { world, errors, warnings: [], notes, checks: checksOf(world), plans };
  }
  for (const plan of plans) {
    const cutter = new MapCutter(world, plan, notes);
    cutter.run();
    sides.push(...cutter.sides);
    errors.push(...[...plan.problems].map((p) => `${plan.name}: ${p}`));
  }
  writeDirections(world, sides);
  const r = validate(world);
  // a door that could not be placed has no direction either: the first error is the one to correct
  const misplaced = plans.some((p) => p.problems.size);
  errors.push(...readable(r.errors, files).filter((e) => !misplaced || !e.includes(": no direction, and none can be derived")));
  // a passage left off a plan for want of a cell is in the notes already, with what to do
  const warnings = r.warnings.filter((w) => !/ is not in the legend$/.test(w) || !notes.some((n) => n.includes(`: ${/passage (\S+) is not/.exec(w)[1]} shares cell`)));
  const long = longNotes(world);
  warnings.push(...long);
  const hints = catalogHints(world);
  warnings.push(...hints.warnings);
  warnings.push(...trapKeys(world));
  const missing = unplaced(world, plans);
  if (missing.length) notes.push(`on no map, though the places beside them are: ${missing.join(", ")}`);
  return { world, errors: [...new Set(errors)], warnings, longNotes: long.length, noCatalog: hints.missing, notes, checks: checksOf(world), plans };
}

