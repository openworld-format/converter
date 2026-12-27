// An .owf world of an older version -> a draft folder at the current version, and the list of what a
// newer converter would write that the old conversion lacks. The mechanical part is openworld-core's
// `upgrade`; the gaps are what `build` would warn about, found with the same functions.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { upgrade } from "openworld-core";
import { validate } from "openworld-validator";
import { catalogHints, longNotes, trapKeys } from "./build.mjs";
import { outputPath } from "./output.mjs";

/** the upgrade of core, with level names as the editor gives them -> { world, notes (sentences), story } */
export function upgradeWorld(world) {
  const r = upgrade(world, { levelName: (i) => `Level ${i + 1}` });
  return { world: r.world, notes: r.notes.map((n) => n.text), story: r.story };
}

/** "id: first, second" for each object, from { id, name } entries */
function perObject(entries) {
  const by = new Map();
  for (const { id, name } of entries) by.set(id, [...(by.get(id) ?? []), name]);
  return [...by].map(([id, names]) => `${id}: ${names.join(", ")}`);
}

/** what the world lacks, by kind -> [{ kind, title, lines }], empty kinds left out. Every line starts
 *  with the id of the object to correct. */
export function gaps(world) {
  const hints = catalogHints(world), list = hints.missing.list;
  const kinds = [
    ["catalog-creatures", "Creatures with no catalog hint", perObject(list.filter((e) => e.kind === "creatures"))],
    ["catalog-npcs", "NPCs with no catalog hint", perObject(list.filter((e) => e.kind === "npcs"))],
    ["catalog-items", "Items and offers with no catalog hint", perObject(list.filter((e) => e.kind === "items"))],
    ["rarity", "Magic items with no rarity", hints.rarity],
    ["name-profile", "Names that carry a profile or hit points", hints.profiles],
    ["trap-keys", "Odd ext keys on traps", trapKeys(world)],
    ["long-notes", "Notes over the limit", longNotes(world)],
    ["validator", "Other warnings of the validator", validate(world).warnings],
  ];
  return kinds.filter(([, , lines]) => lines.length).map(([kind, title, lines]) => ({ kind, title, lines }));
}

const safe = (text) => String(text).replace(/[^\w.-]/g, "_");

/** the file of each object: <type>/<id>.yaml, with a number after a name another object has taken */
function fileNames(objects) {
  const taken = new Set();
  return objects.map((o) => {
    const base = `${safe(o.type)}/${safe(o.id)}`;
    let name = `${base}.yaml`;
    for (let n = 2; taken.has(name); n++) name = `${base}-${n}.yaml`;
    taken.add(name);
    return name;
  });
}

/** writes a world as a draft folder, as `build` reads it: world.yaml, then one file for each object
 *  (a draft with no maps/ keeps the floor plans the objects already have). The folder is new. */
export function writeDraft(world, dir) {
  const write = (file, data) => fs.writeFileSync(outputPath(path.join(dir, file), [".yaml"]), YAML.stringify(data));
  write("world.yaml", { format: world.format, version: world.version, world: world.world });
  const names = fileNames(world.objects);
  world.objects.forEach((o, i) => write(names[i], o));
}

/** the story core took out of a very old world, beside the draft (never inside it, where `build` would read it) */
export function writeStory(story, dir) {
  const file = `${dir.replace(/[/\\]+$/, "")}-story.yaml`;
  fs.writeFileSync(outputPath(file, [".yaml"]), YAML.stringify(story));
  return file;
}
