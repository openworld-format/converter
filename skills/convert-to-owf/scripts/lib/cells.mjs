// Cells of a map, as the map files write them: "4,7" is one cell, "4,7-9,12" every cell of a
// rectangle, both corners included; "4,7 right" is the right-hand side of a cell.
const CELL = /^\d{1,5},\d{1,5}$/;
const SIDE = /^[a-z-]{2,12}$/;

export const key = (x, y) => `${x},${y}`;
export const unkey = (k) => k.split(",").map(Number);

/** "4,7-9,12 right" -> { cells: [[x, y]…], side } */
export function parseCells(text) {
  const [range, side = null, ...more] = String(text).trim().replaceAll(", ", ",").replaceAll(" - ", "-").split(" ");
  const corners = range.split("-");
  if (more.length || corners.length > 2 || !corners.every((c) => CELL.test(c)) || (side && !SIDE.test(side))) throw new Error(`"${text}" is not a cell: write "4,7", "4,7-9,12", or "4,7 right" for a side of a cell`);
  const [x1, y1] = unkey(corners[0]), [x2, y2] = unkey(corners.at(-1));
  const cells = [];
  for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++)
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) cells.push([x, y]);
  return { cells, side };
}

/** YAML reads [5,0-29,0, 5,1-5,10] without quotes as 5, "0-29", 0, 5, "1-5", 10: put together again */
function rejoin(parts) {
  if (parts.every((p) => String(p).includes(","))) return parts;
  // every second comma separates two cells: a cell is x,y and a rectangle x,y-x,y
  const pieces = parts.join(",").split(","), found = [];
  for (let i = 0; i < pieces.length;) {
    const n = pieces[i + 1]?.includes("-") ? 3 : 2;
    found.push(pieces.slice(i, i + n).map((p) => p.trim()).join(","));
    i += n;
  }
  if (found.some((f) => !f.split("-").every((c) => CELL.test(c)))) throw new Error(`"${parts.join(", ")}" is not a list of cells: put quotes around each, as in ["4,7", "4,8-9,12"]`);
  return found;
}

/** one text or a list of them -> every cell */
export const cellList = (texts) => rejoin([texts].flat()).flatMap((t) => parseCells(t).cells);
