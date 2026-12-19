// Cells of a map, as the map files write them: "4,7" is one cell, "4,7-9,12" every cell of a
// rectangle, both corners included; "4,7 right" is the right-hand side of a cell.
const CELLS = /^\s*(\d+)\s*,\s*(\d+)\s*(?:-\s*(\d+)\s*,\s*(\d+)\s*)?([a-z-]+)?\s*$/;

export const key = (x, y) => `${x},${y}`;
export const unkey = (k) => k.split(",").map(Number);

/** "4,7-9,12 right" -> { cells: [[x, y]…], side } */
export function parseCells(text) {
  const m = CELLS.exec(String(text));
  if (!m) throw new Error(`"${text}" is not a cell: write "4,7", "4,7-9,12", or "4,7 right" for a side of a cell`);
  const [x1, y1] = [Number(m[1]), Number(m[2])];
  const [x2, y2] = m[3] === undefined ? [x1, y1] : [Number(m[3]), Number(m[4])];
  const cells = [];
  for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++)
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) cells.push([x, y]);
  return { cells, side: m[5] ?? null };
}

/** YAML reads [5,0-29,0, 5,1-5,10] without quotes as 5, "0-29", 0, 5, "1-5", 10: put together again */
function rejoin(parts) {
  if (parts.every((p) => String(p).includes(","))) return parts;
  const text = parts.join(","), found = text.match(/\d+,\d+(?:-\d+,\d+)?/g) ?? [];
  if (found.join(",") !== text.replace(/\s/g, "")) throw new Error(`"${parts.join(", ")}" is not a list of cells: put quotes around each, as in ["4,7", "4,8-9,12"]`);
  return found;
}

/** one text or a list of them -> every cell */
export const cellList = (texts) => rejoin([texts].flat()).flatMap((t) => parseCells(t).cells);
