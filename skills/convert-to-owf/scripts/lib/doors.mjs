// Where a door, an opening or a stair sits: for each end, the cells that hold it and their side.
import { key } from "./cells.mjs";

/** the two ends of a door given by one spot: the cells, and those across their side */
function facing(plan, door, spot) {
  if (!spot.side) {
    // no side given: the one that faces the other place, when there is only one
    const other = spot.id === door.a ? door.b : door.a;
    const sides = plan.grid.dirs.filter((d) => spot.cells.every(([x, y]) => plan.at(...plan.grid.step(x, y, d)) === other));
    if (sides.length !== 1) throw new Error(`at "${door.at}": say which side of the cell, as in "${key(...spot.cells[0])} ${plan.grid.dirs[0]}" (${sides.length ? "several sides face" : "no side faces"} ${other})`);
    spot = { ...spot, side: sides[0] };
  }
  const across = spot.cells.map(([x, y]) => plan.grid.step(x, y, spot.side));
  const there = plan.at(...across[0]);
  const back = plan.grid.dirs.find((d) => key(...plan.grid.step(...across[0], d)) === key(...spot.cells[0]));
  return [spot, { id: there, cells: across, side: back }];
}

function check(plan, door, ends) {
  const want = [door.a, door.b].filter((id) => plan.places.includes(id));
  for (const e of ends) if (!want.includes(e.id)) throw new Error(`at ${JSON.stringify(door.at)}: cell ${key(...e.cells[0])} is in ${e.id ?? "no place"}, not in ${want.join(" or ")}`);
  if (ends.length === 2 && ends[0].id === ends[1].id) throw new Error(`at ${JSON.stringify(door.at)}: both ends are in ${ends[0].id}`);
  return ends;
}

/** without `at`: the middle of the wall the two places share, the whole of it for an opening */
function middle(plan, door, taken) {
  const wall = plan.wallBetween(door.a, door.b);
  const free = wall.filter((e) => !taken.has(key(e.x, e.y)) && !taken.has(key(...plan.grid.step(e.x, e.y, e.side))));
  const run = free.length ? free : wall;
  if (!run.length) throw new Error(`${door.a} and ${door.b} share no wall on this map: check their cells, or give both ends, as in at: ["4,7 right", "9,7 left"]`);
  const m = (run.length - 1) / 2;
  const cells = door.nature === "opening" ? run : [run[Math.floor(m)]];
  return facing(plan, door, { id: door.a, cells: cells.map((e) => [e.x, e.y]), side: cells[0].side });
}

/** -> [{ id: place, cells, side }], one or two ends on this map */
export function doorEnds(plan, door, taken) {
  const here = [door.a, door.b].filter((id) => plan.places.includes(id));
  if (!here.length) throw new Error(`neither ${door.a} nor ${door.b} is on this map`);
  if (!door.at) {
    if (here.length < 2) throw new Error(`${here[0] === door.a ? door.b : door.a} is not on this map: say where the way out is, as in at: "4,7 right"`);
    return middle(plan, door, taken);
  }
  const spots = [door.at].flat().map((t) => plan.spot(t));
  if (spots.length === 1 && here.length === 2) return check(plan, door, facing(plan, door, spots[0]));
  return check(plan, door, spots);
}
