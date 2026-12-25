// Draws the maps of a built world, read back through openworld-core as any viewer would, so that
// what is compared with the source is the world itself and not the draft.
import path from "node:path";
import { DMShape, readWorld } from "openworld-core";
import { imageTag, loadPicture, n1, pageWidth, rulerSvg, savePng, Scale, svgPage, textTag } from "./picture.mjs";

const HUES = [210, 30, 130, 280, 0, 175, 55, 320, 95, 245];
const DOORS = new Set(["door", "gate", "trapdoor"]);

class LevelDrawing {
  constructor(core, of, level, scale, over) {
    Object.assign(this, { core, of, level, s: scale, over, out: [] });
    this.rooms = core.placedOn(of).filter((o) => (o.level ?? null) === (level ?? null) && core.shapeOf(o.id));
    const own = core.get(of);
    if (own?.shape) this.rooms.unshift({ ...own, origin: { x: 0, y: 0 } });
    this.where = new Map(this.rooms.map((o) => [o.id, o]));
  }

  cells(o) {
    const sh = this.core.shapeOf(o.id), out = [];
    for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.rows[y].length; x++) if (sh.inside(x, y)) out.push([x, y]);
    return out;
  }

  range() {
    const all = this.rooms.flatMap((o) => this.cells(o).map(([x, y]) => [x + o.origin.x, y + o.origin.y]));
    if (!all.length) return null;
    const xs = all.map((c) => c[0]), ys = all.map((c) => c[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  line([x1, y1, x2, y2], colour, width, more = "") {
    this.out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${colour}" stroke-width="${n1(width * this.s.cw)}" stroke-linecap="round" ${more}/>`);
  }

  floor(o, i) {
    const sh = this.core.shapeOf(o.id), hue = HUES[i % HUES.length];
    for (const [x, y] of this.cells(o)) {
      const ground = o.terrain?.[sh.at(x, y)];
      const pts = this.s.corners(x + o.origin.x, y + o.origin.y).join(" ");
      this.out.push(`<polygon points="${pts}" fill="hsl(${hue},70%,55%)" fill-opacity="${this.over ? 0.28 : 0.22}"/>`);
      if (ground) this.out.push(`<polygon points="${pts}" fill="${this.core.kind(ground)?.color ?? "#777"}" fill-opacity="0.6"/>`);
    }
  }

  walls(o) {
    const sh = this.core.shapeOf(o.id), free = new Set(this.core.neighbours(o.id).flatMap((n) => n.edges.map((e) => `${e.x},${e.y} ${e.dir}`)));
    for (const [x, y] of this.cells(o)) for (const d of DMShape.outward(sh, x, y)) {
      const open = free.has(`${x},${y} ${d}`);
      const at = this.s.edge(x + o.origin.x, y + o.origin.y, d);
      if (open) this.line(at, "#fff", 0.05, `stroke-dasharray="${n1(this.s.cw * 0.12)}"`);
      else this.line(at, this.over ? "#d00" : "#222", 0.07);
    }
  }

  /** the cells an end is drawn on, on this map's grid, and its side of them */
  end(p, e) {
    const o = this.where.get(p[e]);
    if (!o) return null;
    const sh = this.core.shapeOf(o.id), found = DMShape.cellsOfId(sh, o.legend, p.id);
    if (!found.length) return null;
    return { side: this.core.wallEdge(p, e), cells: found.map(([x, y]) => [x + o.origin.x, y + o.origin.y]) };
  }

  passage(p) {
    const hidden = [p.side_a, p.side_b].some((s) => s?.visibility === "hidden");
    const colour = hidden ? "#a0f" : DOORS.has(p.nature) ? "#06c" : "#080";
    const ends = ["a", "b"].map((e) => this.end(p, e)).filter(Boolean);
    for (const { side, cells } of ends) for (const c of cells) {
      if (side && p.nature === "opening") this.line(this.s.edge(...c, side), "#fff", 0.1);
      else if (side) this.line(this.s.edge(...c, side), colour, 0.2);
      else this.out.push(textTag(...this.s.centre(...c), this.s.cw * 0.6, { up: "▲", down: "▼" }[this.core.direction(p, this.where.has(p.a) ? "a" : "b")] ?? "◆", `fill="${colour}"`));
    }
  }

  things(o) {
    const sh = this.core.shapeOf(o.id);
    for (const [g, value] of Object.entries(o.legend ?? {})) for (const id of DMShape.legendIds(value)) {
      const t = this.core.get(id);
      if (t?.type === "passage") continue;
      const pts = DMShape.cells(sh, g).map(([x, y]) => this.s.centre(x + o.origin.x, y + o.origin.y));
      for (const [x, y] of pts) this.out.push(`<circle cx="${x}" cy="${y}" r="${n1(this.s.cw * 0.12)}" fill="#a40"/>`);
      const name = t?.name ?? t?.type ?? id;
      this.out.push(textTag(pts[0][0], pts[0][1] + this.s.cw * 0.3, this.s.cw * 0.22, name.length > 18 ? `${name.slice(0, 17)}…` : name, `fill="#a40"`));
    }
  }

  /** small and on the room's first cell, so as not to cover its marks or what the source says there */
  label(o) {
    const [x, y] = this.cells(o)[0];
    const [px, py] = this.s.centre(x + o.origin.x, y + o.origin.y);
    this.out.push(textTag(px - this.s.cw * 0.4, py - this.s.ch * 0.3, this.s.cw * 0.28, o.name ?? o.id, `fill="${this.over ? "#d00" : "#111"}" font-weight="700" style="text-anchor:start"`));
  }

  svg(range) {
    this.rooms.forEach((o, i) => this.floor(o, i));
    this.rooms.forEach((o) => this.walls(o));
    for (const p of this.core.passages) this.passage(p);
    this.rooms.forEach((o) => this.things(o));
    const ruler = rulerSvg(this.s, range, "#999");
    this.rooms.forEach((o) => this.label(o));
    return ruler + this.out.join("");
  }
}

/** one map -> its drawing as SVG (without a picture under it), or null when nothing is placed on it */
export function mapSvg(core, { of, level, hex }) {
  const d = new LevelDrawing(core, of, level, new Scale({}, hex), false), range = d.range();
  return range ? d.svg(range) : null;
}

/** one map -> the picture's path, or null when nothing is placed on it */
export function drawMap(core, { of, level, hex, picture, dir, crop }, out) {
  const pic = picture ? loadPicture(path.resolve(dir, picture.file)) : null;
  const scale = new Scale(picture ?? {}, hex);
  const d = new LevelDrawing(core, of, level, scale, !!pic);
  const range = crop ?? d.range();
  if (!range) return null;
  const box = scale.box(range);
  return savePng(svgPage(box, (pic ? imageTag(pic, 0.75) : "") + d.svg(range)), out, pageWidth(box, scale));
}

/** every map of a world: [{ of, level, hex }] */
export function mapsOf(core) {
  return core.all.filter((o) => o.type === "location" && core.placedOn(o.id).some((c) => core.shapeOf(c.id)))
    .flatMap((o) => core.levels(o.id).filter((l) => l.rooms.length).map((l) => ({ of: o.id, level: l.key, hex: !!core.shapeOf(l.rooms[0].id)?.hex })));
}

export const read = (world) => readWorld(world);
