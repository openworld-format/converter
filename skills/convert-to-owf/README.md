# convert-to-owf

A Claude skill that turns an adventure, in whatever form you have it, into one checked `.owf` file in
the [OpenWorld Format](https://github.com/openworld-format/spec): floor plans, doors, creatures,
treasure, traps and clues. You open the result at [openworld.observer](https://openworld.observer/world).

It takes a PDF, scanned pages, a map, a photo of a sketch, your notes, or a description typed in the
chat. It works through to the end without asking questions, and finishes with a list of what it had to
guess.

The skill is the instructions in [`SKILL.md`](SKILL.md) and [`references/`](references). Its tools,
which do the geometry and the checking, are the npm package
[`openworld-converter`](https://www.npmjs.com/package/openworld-converter), source in
[`scripts/`](scripts). The skill runs them at one exact version (0.7.0), written in `SKILL.md`.

## What it needs

- [Claude Code](https://claude.com/claude-code) or the Claude desktop app with Claude Code, on your
  own computer and your own Claude plan.
- [Node.js](https://nodejs.org) 20.10 or later (it brings `npm` and `npx`).
- An internet connection the first time, to download the tools from npm (see below).
- For PDFs: `pdftotext` and `pdftoppm` from poppler (macOS: `brew install poppler`; Debian and Ubuntu:
  `apt install poppler-utils`). Without them Claude reads PDF pages as pictures, if it can.
- For HEIC photos: a way to turn them into PNG or JPEG first (macOS: `sips`). The tools read only PNG
  and JPEG.

## Install

In Claude Code, or in a Claude Code session of the Claude desktop app (the same commands):

```
/plugin marketplace add openworld-format/converter
/plugin install openworld-converter@openworld-format
```

Or take the folder `skills/convert-to-owf` of this repository and put it in `~/.claude/skills/` (all
your projects) or in `.claude/skills/` of a project.

## Use

Ask in your own words, and give the path of the file:

> Convert ~/Downloads/lost-mine.pdf to OWF

> Here's my sketch for Saturday, make it an OWF: ~/Desktop/chapel.jpg

> Make me an OWF of an abandoned toll house on a mountain pass. Smugglers use the cellar, something
> lives in the attic.

Claude makes a folder `<name>-draft/` next to where the result should go, and delivers `<name>.owf`
there, with a report of what it guessed. Look the maps over before you play.

## What it runs, sends and downloads

Everything below comes from the code of this repository. The skill has no hooks and no servers of its
own, and the tools contain no network code.

**Commands it runs on your machine**, through Claude Code's shell tool, under your permission settings (it asks
before a command you have not allowed):

- `npx --yes --ignore-scripts openworld-converter@0.7.0 <ruler|build|draw|upgrade> …`: the tools. `--yes` lets
  npx install the package without a question; `--ignore-scripts` means no install script of any package
  runs.
- Started by the tools themselves, on Linux only and only when Node has no `process.report`: `which
  ldd`, once, by the renderer's loader (see below).
- `pdftotext` and `pdftoppm -r 150 -png`, on a PDF you gave it (only if installed).
- `sips -s format png`, to convert a HEIC photo, on macOS (only when you give it one).
- Creating the draft folder and writing the files of the draft in it (`world.yaml`, one YAML file per
  place, `maps/*.yaml`, `inventory.md`), and reading the source files you name.

**What the tools do.** `ruler` reads a PNG or JPEG you name and writes a PNG with numbers over it.
`build` reads the draft folder, checks the world with `openworld-validator` and writes the `.owf` file.
`draw` reads the `.owf` file, and with `--draft` the pictures its map files name, and writes PNGs. `upgrade` reads an older `.owf` file, brings it to the current format with `openworld-core` and writes a new draft folder (and, for a very old world, a `-story.yaml` file beside it), never the file itself or an existing folder. They
write only `.owf`, `.png` and (for `upgrade`) `.yaml` files, only inside the folder they are run in (a path outside it, or a
link leading out, is refused). Their own code (`scripts/`), and that of `openworld-core`, `openworld-validator` and `yaml`, opens no
network connection, runs no other program and reads no environment variable. One exception, in the
loader of `@resvg/resvg-js` (the picture renderer): on Linux, when Node has no `process.report`, it runs
`which ldd` once, to tell musl from glibc, and reads that file. `draw` and `ruler` ask the system for its
installed fonts to write the numbers.

**What is downloaded**, from `registry.npmjs.org`, by npx, the first time (afterwards from npm's cache,
normally `~/.npm/_cacache`): the package `openworld-converter@0.7.0`, and what it depends on. The package pins its direct
dependencies to exact versions, and what they depend on follows their own ranges: `openworld-core`, `openworld-validator` (which brings its own
copy of `openworld-core` and `ajv`, `fast-deep-equal`, `fast-uri`, `json-schema-traverse`,
`require-from-string`), `yaml`, and `@resvg/resvg-js`, and with it the one native renderer for your
system and processor (`@resvg/resvg-js-<platform>`, for example `darwin-arm64` or `linux-x64-gnu`),
which npm picks and fetches by itself. npm sends the requests it always sends to its registry
(package names and versions, your IP address, npm's user agent); nothing of yours is in them.
Nothing else is downloaded: the validator's schemas are inside the package.

**What is sent.** Claude Code sends your conversation to Anthropic, as it always does: the text and
the pictures of the source that Claude reads, and the files it writes, are part of that. This is how
Claude reads your source at all. The skill sends nothing anywhere else: your source, drafts and
worlds are not uploaded to openworld.observer or to any other server. The link to openworld.observer in
the final message is only for you to open.

**What stays local**: the source files, the draft folder, the pictures drawn from it and the `.owf`
file; they are only on your disk (and in what Claude Code sends to Anthropic as above).

## First publication of the package (for the owner)

The release workflow ([`.github/workflows/release.yml`](../../.github/workflows/release.yml)) publishes
on a tag `vX.Y.Z`, always with provenance, and never by hand. Trusted publishing (no token) is set in
a package's settings, so it needs the package to exist. The first publication therefore uses a token,
once. With an account that may publish under the name `openworld-converter` (free on 2026-12-21):

1. On npmjs.com, create a granular access token: read and write, limited to this one package (if npm
   will not let you choose a package that does not exist yet, limit it to the packages and scopes you
   would allow for a single day), with the shortest expiry offered.
2. On GitHub, in the settings of `openworld-format/converter`, Secrets and variables, Actions: add a
   repository secret `NPM_TOKEN` with the token.
3. Push the tag `v<the version in package.json>`. The workflow sees the secret, and only its publishing
   step does, as the environment variable of the one command that publishes; GitHub masks it in logs.
4. After the first release, on npmjs.com, the package `openworld-converter`, Settings, Trusted
   Publisher, GitHub Actions: organisation or user `openworld-format`, repository `converter`,
   workflow filename `release.yml`.
5. Delete the `NPM_TOKEN` secret on GitHub and revoke the token on npmjs.com. From then on a tag
   publishes with trusted publishing; a version already on npm is skipped.

## Whose world is it?

The licence covers the converter, not what you convert. A converted world keeps the terms of its source:
turning a book you own into a file for your own table does not give you the right to share that file.

## Licence

[MIT](LICENSE).
