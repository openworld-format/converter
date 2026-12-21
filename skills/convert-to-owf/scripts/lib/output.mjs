// Where the tools may write. The agent that runs them reads sources written by strangers, so what it
// passes on the command line is not trusted: only .owf and .png files, only inside the folder the
// command runs in.
import fs from "node:fs";
import path from "node:path";

/** a path for a new file -> the same, absolute, its folder made; throws when it may not be written */
export function outputPath(file) {
  const base = fs.realpathSync(process.cwd()) + path.sep;
  const full = path.resolve(base, file);
  if (!full.startsWith(base)) throw new Error(`${file} is outside ${base}: run the command from the folder the result should go in`);
  if (![".owf", ".png"].includes(path.extname(full))) throw new Error(`${file}: the tools write only .owf and .png files`);
  const folder = path.dirname(full);
  // a link inside the folder may lead out of it: look at where the nearest folder that exists really
  // is before making anything (a link that leads nowhere is refused too, as realpath throws on it)
  let existing = folder;
  while (!fs.lstatSync(existing, { throwIfNoEntry: false })) existing = path.dirname(existing);
  const inside = (p) => (fs.realpathSync(p) + path.sep).startsWith(base);
  if (!inside(existing)) throw new Error(`${file} leads outside ${base}`);
  fs.mkdirSync(folder, { recursive: true });
  if (!inside(folder)) throw new Error(`${file} leads outside ${base}`);
  if (fs.lstatSync(full, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${file} is a link: name a file`);
  return full;
}
