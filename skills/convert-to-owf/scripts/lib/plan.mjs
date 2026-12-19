// One map file of a draft: which cell belongs to which place, where the doors and the marked
// things are. Everything is in the map's own cells; build.mjs cuts it into the places' shapes.
import { DMShape } from "openworld-core";
import { cellList, key, parseCells, unkey } from "./cells.mjs";

const KEYS = new Set(["of", "level", "hex", "picture", "rooms", "plan", "letters", "solid", "doors", "marks", "ground"]);

/** places from a drawing in letters: one letter per place */
function fromLetters(map, put, problems) {
  const letters = map.letters ?? {};
  String(map.plan).replace(/\n+$/, "").split("\n").forEach((row, y) => [...row].forEach((c, x) => {
    if (c === " " || c === ".") return;
    if (letters[c]) put(letters[c], x, y);
    else problems.add(`plan: the letter "${c}" (first at ${key(x, y)}) is not in letters`);
  }));
}

export class Plan {
  constructor(name, map) {
    this.name = name;
    this.map = map;
    this.owner = new Map(); // "x,y" -> place id
    this.under = new Set(); // cells of the location the map is of, which the others stand on
    this.grid = DMShape.grid(!!map.hex);
    this.problems = new Set();
    for (const k of Object.keys(map)) if (!KEYS.has(k)) this.problems.add(`"${k}" is not a key of a map file (${[...KEYS].join(", ")})`);
    if (!map.of) this.problems.add(`"of" is missing: the id of the location whose places this map shows`);
    const put = (id, x, y) => this.put(id, x, y);
    if (map.plan) fromLetters(map, put, this.problems);
    for (const [id, list] of Object.entries(map.rooms ?? {})) this.attempt(`rooms, ${id}`, () => cellList(list).forEach(([x, y]) => put(id, x, y)));
    this.unread = this.problems.size > 0; // a place that could not be read makes every later check misleading
    this.attempt("solid", () => cellList(map.solid ?? []).forEach(([x, y]) => this.owner.delete(key(x, y))));
  }

  attempt(where, fn) {
    try { return fn(); } catch (err) { this.problems.add(`${where}: ${err.message}`); return null; }
  }

  put(id, x, y) {
    const k = key(x, y);
    if (id === this.map.of) { this.under.add(k); return; }
    const other = this.owner.get(k);
    if (other && other !== id) this.problems.add(`cell ${k} is in both ${other} and ${id}`);
    this.owner.set(k, id);
  }

  at(x, y) { return this.owner.get(key(x, y)) ?? (this.under.has(key(x, y)) ? this.map.of : null); }

  cellsOf(id) {
    const list = id === this.map.of ? [...this.under] : [...this.owner].filter(([, o]) => o === id).map(([k]) => k);
    return list.map(unkey);
  }

  get places() { return [...new Set([...this.owner.values(), ...(this.under.size ? [this.map.of] : [])])]; }

  /** the pieces a place falls into; more than one is nearly always a misread cell */
  pieces(id) {
    const left = new Set(this.cellsOf(id).map(([x, y]) => key(x, y)));
    const out = [];
    while (left.size) {
      const piece = [], queue = [left.values().next().value];
      left.delete(queue[0]);
      while (queue.length) {
        const k = queue.pop(), [x, y] = unkey(k);
        piece.push(k);
        for (const d of this.grid.dirs) {
          const n = key(...this.grid.step(x, y, d));
          if (left.delete(n)) queue.push(n);
        }
      }
      out.push(piece);
    }
    return out;
  }

  /** every edge place `a` shares with place `b`, as [{ x, y, side }] in a's cells */
  sharedEdges(a, b) {
    const out = [];
    for (const [x, y] of this.cellsOf(a)) for (const side of this.grid.dirs)
      if (this.at(...this.grid.step(x, y, side)) === b) out.push({ x, y, side });
    return out;
  }

  /** the longest straight stretch of wall two places share, in order along it */
  wallBetween(a, b) {
    const edges = this.sharedEdges(a, b);
    const left = new Map(edges.map((e) => [`${key(e.x, e.y)} ${e.side}`, e]));
    let best = [];
    for (const e of edges) {
      const along = e.side === "up" || e.side === "down" ? [1, 0] : [0, 1];
      const run = [];
      for (let i = 0; left.has(`${key(e.x + along[0] * i, e.y + along[1] * i)} ${e.side}`); i++) run.push(left.get(`${key(e.x + along[0] * i, e.y + along[1] * i)} ${e.side}`));
      if (run.length > best.length) best = run;
    }
    return best;
  }

  /** "4,7 right" -> its cells, side and the place they are in, checked */
  spot(text) {
    const { cells, side } = parseCells(text);
    if (side && !this.grid.dirs.includes(side)) throw new Error(`"${text}": the sides of a cell are ${this.grid.dirs.join(", ")} (as drawn, not compass directions)`);
    const id = this.at(...cells[0]);
    if (!id) throw new Error(`"${text}": cell ${key(...cells[0])} is in no place`);
    const stray = cells.find(([x, y]) => this.at(x, y) !== id);
    if (stray) throw new Error(`"${text}": cell ${key(...stray)} is not in ${id} like the first one`);
    return { id, cells, side };
  }
}
