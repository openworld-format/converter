// Pictures: a ruler laid over a source map, and the plans of a built world, over the source or alone.
import fs from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { DMShape } from "openworld-core";
import { outputPath } from "./output.mjs";

const n1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const MAX_SIDE = 2000;

function jpegSize(b) {
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += m === 0xff ? 1 : 2 + (m >= 0xd0 && m <= 0xd9 ? 0 : b.readUInt16BE(i + 2));
  }
  return null;
}

/** a PNG or JPEG file -> { w, h, href } */
export function loadPicture(file) {
  const b = fs.readFileSync(file);
  if (b.toString("latin1", 1, 4) === "PNG") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), href: `data:image/png;base64,${b.toString("base64")}` };
  const size = b[0] === 0xff && b[1] === 0xd8 ? jpegSize(b) : null;
  if (!size) throw new Error(`${file}: only PNG and JPEG pictures are read; convert it first (macOS: sips -s format png in.heic --out out.png)`);
  return { ...size, href: `data:image/jpeg;base64,${b.toString("base64")}` };
}

export function savePng(svg, out, width) {
  fs.writeFileSync(outputPath(out), new Resvg(svg, { fitTo: { mode: "width", value: Math.round(width) }, background: "#fff", font: { loadSystemFonts: true, defaultFontFamily: "Arial" } }).render().asPng());
  return out;
}

/** cells of a map to pixels of its picture: { cell (a number or [w, h]), left, top } */
export class Scale {
  constructor({ cell = 40, left = 0, top = 0 } = {}, hex = false) {
    [this.cw, this.ch] = Array.isArray(cell) ? cell : [cell, cell];
    Object.assign(this, { left, top, hex, grid: DMShape.grid(hex) });
  }

  point([x, y]) { return [n1(this.left + x * this.cw), n1(this.top + y * this.ch)]; }
  corners(x, y) { return this.grid.corners(x, y).map((p) => this.point(p)); }
  centre(x, y) { return this.point(this.grid.centre(x, y)); }
  edge(x, y, side) { const [a, b, c, d] = this.grid.edge(x, y, side); return [...this.point([a, b]), ...this.point([c, d])]; }

  /** the pixels of a rectangle of cells [x1, y1, x2, y2], with a margin for the numbers */
  box([x1, y1, x2, y2], margin = 1.2) {
    const [l, t] = this.point([x1 - margin, (y1 - margin) * this.grid.rowH]);
    const [r, b] = this.point([x2 + 1 + margin, (y2 + 1 + margin) * this.grid.rowH]);
    return [l, t, r - l, b - t];
  }
}

const textTag = (x, y, size, s, more = "") => `<text x="${n1(x)}" y="${n1(y)}" font-size="${n1(size)}" font-family="Arial, Helvetica, sans-serif" text-anchor="middle" dominant-baseline="central" paint-order="stroke" stroke="#fff" stroke-width="${n1(size / 4)}" stroke-linejoin="round" ${more}>${esc(s)}</text>`;

/** grid lines and numbers over the cells of `range` */
export function rulerSvg(scale, [x1, y1, x2, y2], colour = "#e0218a") {
  const out = [], thin = scale.cw / 60, size = Math.min(scale.cw, scale.ch) * 0.5;
  if (scale.hex) {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++)
      out.push(`<polygon points="${scale.corners(x, y).join(" ")}" fill="none" stroke="${colour}" stroke-width="${n1(thin * 1.5)}" opacity="0.7"/>`, textTag(...scale.centre(x, y), size * 0.5, `${x},${y}`, `fill="${colour}"`));
    return out.join("");
  }
  const line = (a, b, i) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${colour}" stroke-width="${n1(i % 5 ? thin : thin * 3)}" opacity="${i % 5 ? 0.55 : 0.85}"/>`;
  for (let x = x1; x <= x2 + 1; x++) out.push(line(scale.point([x, y1]), scale.point([x, y2 + 1]), x));
  for (let y = y1; y <= y2 + 1; y++) out.push(line(scale.point([x1, y]), scale.point([x2 + 1, y]), y));
  // the number of a column or a row is beside its cells, on all four sides
  for (let x = x1; x <= x2; x++) for (const y of [y1 - 0.5, y2 + 1.5]) out.push(textTag(...scale.point([x + 0.5, y]), size, x, `fill="${colour}" font-weight="${x % 5 ? 400 : 700}"`));
  for (let y = y1; y <= y2; y++) for (const x of [x1 - 0.5, x2 + 1.5]) out.push(textTag(...scale.point([x, y + 0.5]), size, y, `fill="${colour}" font-weight="${y % 5 ? 400 : 700}"`));
  return out.join("");
}

export function svgPage([x, y, w, h], body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;
}

export const imageTag = (p, opacity = 1) => `<image x="0" y="0" width="${p.w}" height="${p.h}" href="${p.href}" opacity="${opacity}"/>`;

/** a picture with a ruler in pixels, to read where its grid starts and how big its cells are */
function pixelRuler(pic, [l, t, w, h]) {
  const step = [10, 20, 50, 100, 200, 500].find((s) => w / s <= 24) ?? 1000;
  const out = [], size = w / 80;
  for (let x = Math.ceil(l / step) * step; x <= l + w; x += step) out.push(`<line x1="${x}" y1="${t}" x2="${x}" y2="${t + h}" stroke="#e0218a" stroke-width="${w / 1800}"/>`, textTag(x, t + size, size, x, `fill="#e0218a"`));
  for (let y = Math.ceil(t / step) * step; y <= t + h; y += step) out.push(`<line x1="${l}" y1="${y}" x2="${l + w}" y2="${y}" stroke="#e0218a" stroke-width="${w / 1800}"/>`, textTag(l + size * 1.6, y, size, y, `fill="#e0218a"`));
  return svgPage([l, t, w, h], imageTag(pic) + out.join(""));
}

/** `ruler`: the picture with cells numbered over it or, without a cell size, with pixels */
export function ruler(file, out, { cell, left, top, hex, crop, width }) {
  const pic = loadPicture(file);
  if (!cell) {
    const box = crop ? [crop[0], crop[1], crop[2] - crop[0], crop[3] - crop[1]] : [0, 0, pic.w, pic.h];
    return savePng(pixelRuler(pic, box), out, width ?? Math.min(MAX_SIDE, Math.max(1400, box[2])));
  }
  const s = new Scale({ cell, left, top }, hex);
  const range = crop ?? [0, 0, Math.max(0, Math.floor((pic.w - s.left) / s.cw) - 1), Math.max(0, Math.floor((pic.h - s.top) / s.ch / s.grid.rowH) - 1)];
  const box = s.box(range);
  return savePng(svgPage(box, imageTag(pic) + rulerSvg(s, range)), out, width ?? pageWidth(box, s));
}

/** wide enough to read every cell, never more than a picture that is easy to look at */
export const pageWidth = (box, s) => Math.min(MAX_SIDE, MAX_SIDE * box[2] / box[3], box[2] / s.cw * 60);

export { esc, n1, textTag };
