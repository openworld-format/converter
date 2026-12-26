# Maps

One file per map and per floor, `maps/<name>.yaml` in the draft folder. It says which cells each
place covers and where the doors are; `build` turns that into floor plans.

```yaml
of: cave                       # the location whose child places this map shows
level: cellar                  # only when that location has `levels`: the key of this floor
hex: false                     # true for a hex map
picture: { file: ../p81.png, cell: 22.8, left: 58, top: 230 }   # what the ruler was set to
rooms:
  guard-room: 6,3-8,5           # corner to corner, both included
  long-corridor: ["5,0-29,0", "5,1-5,10"]      # an L: two rectangles
  fountain-hall: ["9,3-11,5", "10,2"] 
solid: ["7,4"]                 # a pillar: taken out of whatever room it is in
doors:
  - { id: guard-door, a: guard-room, b: long-corridor, nature: door }
  - { id: secret-1, a: guard-room, b: fountain-hall, nature: door, at: "8,4 right",
      side_a: { visibility: hidden, discovery: "a search of the east wall" } }
  - { id: way-in, a: fountain-hall, b: hillside, nature: tunnel, at: "10,5 down" }
marks:
  - { id: cellar-stairs, at: "5,10" }          # a passage written in its own file
  - { id: fountain, at: "10,4-11,4" }          # an object in that room's contents, on two cells
ground:
  - { kind: shallow-water, cells: ["9,3-9,5"] }
```

In YAML, quote every cell inside `{ }` or `[ ]`: the comma would split it.

## Cells

- Column first, then row, from 0, as the ruler numbers them. `4,7` is a cell, `4,7-9,12` a rectangle.
- `4,7 right` is a side of a cell. Sides are **as drawn** (`up`, `right`, `down`, `left`; on hexes
  `up-right`, `right`, `down-right`, `down-left`, `left`, `up-left`), never compass directions.
  `build` works out the compass from `orientation`.
- Every place's cells are its own: no cell in two places on one floor.
- Walls have no thickness. Rooms that touch on the map share an edge. Rock between rooms is simply
  cells nobody has. When a map draws walls a whole cell thick, give a doorway's cell to one of the
  two rooms, so that they touch.
- Round rooms, diagonals and cave walls become steps: a cell belongs to the room when at least half
  of it does. A round or eight-sided room 5 cells wide or more loses its corner cells; a smaller
  one stays a square, or it turns into a cross, and its description says it is round.
- **Several things in one cell.** Where two want one cell (two exits in a corner, a door and
  stairs, an altar in front of a door), `build` writes them all in the cell as a legend list
  (OWF 0.16: `X: [door-north, door-west, altar]`), reuses a list wherever the same ids stand
  together, and draws the walls open. Give each passage its `at` side, so that they are on
  different sides of the cell: two passages on one side stay apart (the validator warns about that),
  and `build` notes the one left out; it is still listed as an exit, but the wall looks closed on
  the plan of that room. Move one with `at`, or make a short corridor part of the room it serves.
  With `version` before 0.16 in `world.yaml` a list is an error, so one thing holds a cell: passages
  come before objects, and `build` notes the one left out. Mark an object on the next cell (the
  altar one row in front of the secret door behind it). Where the map leaves no choice (a
  one-cell prison with two doors), leave it.

For an irregular cave or a small sketch, letters can be quicker than rectangles. Both can be in one
file:

```yaml
plan: |
  ..CCC....
  .CCCCCAAA
  ..CC..AAA
letters: { C: cavern, A: antechamber }
```

Keep rows short (under about 30): beyond that, use rectangles.

## Doors and other passages

An entry in `doors` is the passage itself (`id`, `a`, `b`, and any attribute of a passage in
`objects.md`), plus `at`:

- no `at`: the middle of the wall the two share; for an `opening`, all of that wall;
- `at: "4,7 right"`: in that side of that cell, which is in either of the two rooms. A wide gate
  takes a range: `"4,7-4,9 right"`;
- a way off the map (the front door): one end is on the map, so `at` is required. When its other end
  is on another map, put the same passage in that map's `marks`, with its side there;
- ends that do not touch (a tunnel under the hill): both, `at: ["4,7 right", "12,3 left"]`.

Use the natures of the source: `door`, `gate`, `opening` (nothing there: a corridor running into a
hall), `stairs`, `ladder`, `trapdoor`, `tunnel`, `portal`, `window`.

**Stairs between floors**: write the passage once, in its own file, with `side_a: { direction:
down }` and `side_b: { direction: up }`, and put it in `marks` on both maps.

**Holes in a floor or ceiling** are a `shaft`, `trapdoor` or `ladder` with a side going `up` or
`down`, never an `opening`, which is always in a wall.

**Secret doors**: hide the side the text says. When nothing says, hide it from the more public side
(the corridor, the room the party reaches first) and leave it plain from the other.

**Natural caves** whose caverns run into one another: set `bounded: false` on the cave location
instead of listing an opening for each. Walls then appear only against rock, and `draw` dashes the joins. A cavern behind a real
door says `bounded: true`. Where a few caverns sit among built rooms, set it on each of them; from a
cavern into a built room still takes a passage.

Old-school map signs: a small rectangle across a wall is a door, two of them a double door; `S` a
secret door; a dotted line an opening or a change of area; parallel bars stairs, narrowing
downwards; a crossed square a pit or trap; `C` in a box usually a chest or coffin (the text says).

## The ruler

```bash
npx --yes --ignore-scripts openworld-converter@0.3.0 ruler p81.png --out r.png                  # numbers in pixels
npx --yes --ignore-scripts openworld-converter@0.3.0 ruler p81.png --crop 50,220,350,420 --out r.png     # zoomed in
npx --yes --ignore-scripts openworld-converter@0.3.0 ruler p81.png --cell 22.8 --left 58 --top 230 --crop 0,0,29,28 --out r.png
```

Look at the whole picture first: titles, notes and the north arrow are outside what the ruler shows.

1. Without `--cell`, read in pixels two walls far apart and count the squares between them: cell =
   distance ÷ squares. The longer the stretch, the better. `--left` and `--top` are where cell 0,0
   starts; choose them so that the whole map has coordinates of 0 or more.
2. With `--cell`, look at all four corners. If the lines drift away from the map's grid across the
   picture, the cell size is off by the drift divided by the number of cells; fix it before reading
   anything. `--cell 22.8,23.1` gives width and height apart, for a stretched scan.
3. Crop to areas of about 20 × 20 cells and read the rooms there. Read corners, not middles.

The scale in feet goes in `grid` on the location or the world (`{ size: 10, unit: ft }`), north in
`orientation` (`{ up: e }` when east is at the top of the page).

**A sketch with no grid**: start from a size written on it. A hall marked "30 ft wide" and drawn
440 pixels wide is 6 cells of 5 ft, so a cell is 73 pixels. With nothing written, make the narrowest
corridor one cell, and note the scale as a guess. Lay the ruler the same way and snap walls to the
nearest line. What matters, in order: which room touches which, where the doors are, each room's size
in cells (measure it, rather than snapping its two walls apart from each other), and last its exact
place. Sliding a room by a cell so that it meets its neighbour is right.

**A photo**: straighten and crop it first if it is at an angle, and convert HEIC to PNG (`sips -s
format png in.heic --out out.png` on a Mac, else ImageMagick). Only PNG and JPEG are read.

**Several maps of one building**: floors in one location with `levels`, on the same cells, so that
stairs arrive where they leave. Different buildings or areas: a location each, with its own grid.

## With no picture

Plan it on the grid: a 10 ft corridor is two cells of 5 ft, an ordinary room 4 to 8 cells a side.
Give rooms different sizes and shapes according to what they are for, let them share walls, and
include at least one loop, so that there is more than one way around.

Floors of one building share their cells. Start with the ground floor, away from 0,0 so that a cellar
can reach beyond the house, and keep the upper floors inside its outline:

```yaml
# maps/ground.yaml
of: house
level: ground
rooms: { hall: "10,5-15,9", kitchen: "16,5-19,9" }
doors:
  - { id: front-door, a: hall, b: road, nature: door, at: "12,9 down" }
  - { id: kitchen-door, a: hall, b: kitchen, nature: door }
marks: [{ id: cellar-stairs, at: "19,5" }]
---
# maps/cellar.yaml (another file): the stairs on the same cell, the tunnel running out past the house
of: house
level: cellar
rooms: { cellar: "14,5-19,9", tunnel: "16,10-16,24" }
doors: [{ id: tunnel-mouth, a: cellar, b: tunnel, nature: opening }]
marks: [{ id: cellar-stairs, at: "19,5" }]
```
