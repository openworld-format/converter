# OpenWorld converter

Give Claude an adventure in whatever form you have it, and get back a world you can walk through: a
single `.owf` file in the [OpenWorld Format](https://github.com/openworld-format/spec), with its floor
plans, doors, creatures, treasure, traps and clues. Open it at
[openworld.observer](https://openworld.observer/world).

It takes a PDF, scanned pages, a map, a photo of a sketch, your notes, or a paragraph typed in the
chat. It works through to the end without asking questions, and finishes with a list of what it had
to guess, so you know what to check.

This is a **skill** for [Claude Code](https://claude.com/claude-code): instructions Claude follows, with
the tools it needs. It runs on your own computer and your own Claude plan.

## Install

You need Claude Code and [Node.js](https://nodejs.org) 20 or later. For PDFs, also `pdftotext` and
`pdftoppm` (macOS: `brew install poppler`; Debian and Ubuntu: `apt install poppler-utils`).

In Claude Code:

```
/plugin marketplace add openworld-format/converter
/plugin install openworld-converter@openworld-format
```

## Use

Ask in your own words, and give the path of the file:

> Convert ~/Downloads/lost-mine.pdf to OWF

> Here's my sketch for Saturday, make it an OWF: ~/Desktop/chapel.jpg

> Make me an OWF of an abandoned toll house on a mountain pass. Smugglers use the cellar, something
> lives in the attic.

With a source, it converts what is there and adds nothing. With only a description, it invents the
rest, and tells you so.

Look the maps over before you play. Rooms on a printed grid come out best; sketches without a grid keep
their rooms, doors and proportions, but the sizes are read by eye.

## Whose world is it?

The licence of this repository covers the converter, not what you convert. A converted world keeps
the terms of its source: turning a book you own into a file for your own table does not give you the
right to share that file. Share only what you wrote, or what its licence lets you share.

## How it works

Claude reads the source and writes the text; ordinary code does the geometry and the checking.

1. An inventory of every place, connection, map, creature and object in the source.
2. The tree of places and the passages between them.
3. The maps. A numbered ruler is laid over the picture, so that each room's cells are read off it.
   The code cuts the floor plans, places the doors and works out the directions.
4. The contents of each place.
5. The [validator](https://github.com/openworld-format/validator) checks the world, and the finished
   maps are drawn over the originals and compared.
6. The `.owf` file, and what to check in it.

The tools also work by hand:

```bash
npx --yes --ignore-scripts openworld-converter@0.1.0 ruler map.png --cell 22.8 --left 58 --top 230
npx --yes --ignore-scripts openworld-converter@0.1.0 build my-draft --out my-world.owf
npx --yes --ignore-scripts openworld-converter@0.1.0 draw my-world.owf --draft my-draft
```

The skill's [README](skills/convert-to-owf/README.md) says exactly what it runs on your machine, what it
downloads and what it sends. Short version: the tools are an npm package, downloaded once from npm;
they open no connection of their own; your files go nowhere except, as with any Claude conversation, to
Anthropic.

[`references/maps.md`](skills/convert-to-owf/references/maps.md) describes the map files,
[`references/objects.md`](skills/convert-to-owf/references/objects.md) everything else in a draft.

## Licence

[MIT](LICENSE), for the skill and its tools.
