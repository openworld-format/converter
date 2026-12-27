#!/usr/bin/env node
// The tools of the convert-to-owf skill. `owf` prints how to use them.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { build, NOTE_LIMIT } from "./lib/build.mjs";
import { drawMap, mapsOf, read } from "./lib/draw.mjs";
import { newFolder, outputPath } from "./lib/output.mjs";
import { ruler } from "./lib/picture.mjs";
import { gaps, storyPath, upgradeWorld, writeDraft, writeStory } from "./lib/upgrade.mjs";

const USAGE = `owf ruler <picture> [--out ruler.png] [--cell 24 | --cell 24,23.5] [--left 0] [--top 0] [--hex] [--crop x1,y1,x2,y2]
    Lays numbers over a source map. Without --cell they are pixels (and so is --crop); with it,
    cells, whose first one has its top left corner at --left, --top.
owf build <draft folder> [--out world.owf]
    Cuts the draft's maps into floor plans, checks the world, writes it when it has no errors.
owf draw <world.owf> [--draft <draft folder>] [--out folder] [--map name] [--crop x1,y1,x2,y2]
    Draws every map of the world; with --draft, over the pictures its map files name.
owf upgrade <world.owf> [--out <new draft folder>]
    Brings an older world to the current format as a draft folder (the file is not touched), and lists
    what a newer conversion would add: build the draft again to write a new file.
Results are written only inside the folder the command runs in.`;

const OPTIONS = {
  out: { type: "string" }, cell: { type: "string" }, left: { type: "string" }, top: { type: "string" },
  hex: { type: "boolean" }, crop: { type: "string" }, draft: { type: "string" }, map: { type: "string" }, help: { type: "boolean", short: "h" },
};

function numbers(text, name, count) {
  if (text === undefined) return undefined;
  const list = text.split(",").map(Number);
  if (list.some(Number.isNaN) || !count.includes(list.length)) throw new Error(`--${name} ${text}: expected ${count.join(" or ")} numbers separated by commas`);
  return list.length === 1 ? list[0] : list;
}

function runRuler([file], o) {
  const out = ruler(file, o.out ?? "ruler.png", {
    cell: numbers(o.cell, "cell", [1, 2]), left: numbers(o.left, "left", [1]) ?? 0, top: numbers(o.top, "top", [1]) ?? 0,
    hex: o.hex, crop: numbers(o.crop, "crop", [4]),
  });
  console.log(out);
}

const list = (title, lines) => { if (lines.length) console.log(`\n${title} (${lines.length})\n${lines.map((l) => `  - ${l}`).join("\n")}`); };

function count(world) {
  const n = {};
  for (const o of world.objects) if (!o.template) n[o.type] = (n[o.type] ?? 0) + 1;
  const shaped = world.objects.filter((o) => o.shape).length;
  return `${Object.entries(n).map(([t, c]) => `${c} ${t}`).join(", ")}; ${shaped} locations have a floor plan`;
}

function runBuild([dir], o) {
  const r = build(dir);
  list("ERRORS", r.errors);
  list("Warnings", r.warnings);
  if (r.longNotes) console.log(`\nNotes over ${NOTE_LIMIT} characters: ${r.longNotes}. Shorten them before delivering.`);
  const m = r.noCatalog;
  if (m && m.creatures + m.npcs + m.items) console.log(`\nWithout a catalog hint: ${m.creatures} creatures, ${m.npcs} NPCs, ${m.items} items (first: ${m.first.join(", ")}). Add one where the source names a stat block or a standard item.`);
  list("Notes", r.notes);
  list("To check (ext.converter.check)", r.checks.map((c) => `${c.name} [${c.id}]${c.source ? ` (${c.source})` : ""}: ${c.check}`));
  if (r.world) console.log(`\n${count(r.world)}`);
  if (r.errors.length || !r.world) { console.log("\nNot written: correct the errors first."); process.exitCode = 1; return; }
  const out = o.out ?? `${path.basename(path.resolve(dir))}.owf`;
  fs.writeFileSync(outputPath(out), `${JSON.stringify(r.world, null, 1)}\n`);
  console.log(`\nWritten: ${out}`);
}

function runDraw([file], o) {
  const core = read(JSON.parse(fs.readFileSync(file, "utf8")));
  const dir = o.out ?? "maps-drawn";
  const drafts = o.draft ? build(o.draft).plans.map((p) => ({ ...p.map, name: path.basename(p.name, ".yaml"), dir: path.join(o.draft, "maps") })) : [];
  const maps = drafts.length ? drafts : mapsOf(core).map((m) => ({ ...m, name: m.level ? `${m.of}-${m.level}` : m.of }));
  for (const m of maps.filter((x) => !o.map || x.name === o.map)) {
    const png = drawMap(core, { ...m, crop: numbers(o.crop, "crop", [4]) }, path.join(dir, `${path.basename(m.name)}.png`));
    console.log(png ?? `${m.name}: nothing is placed on it`);
  }
}

function runUpgrade([file], o) {
  const old = JSON.parse(fs.readFileSync(file, "utf8"));
  const { world, notes, story } = upgradeWorld(old);
  const dir = o.out ?? `${path.basename(file, path.extname(file))}-draft`;
  const storyFile = story ? storyPath(dir) : null;
  newFolder(dir);
  writeDraft(world, dir);
  console.log(`${file}: version ${old.version ?? "0.1"} -> ${world.version}; draft written to ${dir}/ (${world.objects.length} objects, ids unchanged)`);
  list("Upgrade notes", notes);
  if (story) console.log(`\nThe story of this old world was taken out of it: written to ${writeStory(story, storyFile)}. Put back what the current format has room for, by hand.`);
  const found = gaps(world);
  console.log(found.length ? "\nGAPS: what a newer conversion would add or correct. Fill only these, from the source." : "\nGAPS: none.");
  for (const g of found) list(`${g.kind}: ${g.title}`, g.lines);
}

const COMMANDS = { ruler: runRuler, build: runBuild, draw: runDraw, upgrade: runUpgrade };

try {
  const { values, positionals: [command, ...rest] } = parseArgs({ options: OPTIONS, allowPositionals: true });
  if (!COMMANDS[command] || !rest.length) { console.log(USAGE); process.exitCode = command && !values.help ? 1 : 0; } else COMMANDS[command](rest, values);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
