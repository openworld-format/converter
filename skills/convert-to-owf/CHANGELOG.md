# Changelog

## 0.7.0 — 2026-12-27

No change to the format.

- **Updating an existing `.owf`**: new command `owf upgrade <world.owf> [--out <new folder>]`. It runs `upgrade` of `openworld-core` 0.17.0 on the world (same ids; only what the format changed is rewritten), writes the result as a draft folder (`world.yaml`, then `objects/<number>-<type>-<id>.yaml`, numbered in the order of the world's objects, which `build` reads back unchanged; it has no `maps/`, so `build` keeps the floor plans the world has), and never touches the file or writes into a folder that is not empty. It prints the upgrade notes, then the gaps: what `build` warns about, by kind (`catalog-creatures`, `catalog-npcs`, `catalog-items`, `rarity`, `name-profile`, `trap-keys`, `long-notes`, `validator`), one line per object with its id. A story that core takes out of a world before 0.7 is written beside the draft (`<folder>-story.yaml`), never inside it.
- `SKILL.md` has an "Updating an existing .owf" section (fill only the gaps, keep every id, show a summary before building, build to a new file) and `references/update.md` says what to write for each kind; the description mentions updating a world to a newer format version.
- `catalogHints` also returns `missing.list` (kind, id, name of each entry without a hint), `profiles` and `rarity` (the warnings of `warnings`, apart). The tools write `.yaml` files only for `upgrade`.
- Depends on `openworld-core` 0.17.0 (was 0.16.0), exact; `openworld-validator` stays 0.14.1.

## 0.6.0 — 2026-12-27

Reads and writes OWF 0.19.

- `build` writes worlds of version 0.19 (the guide's example `world.yaml` says `version: "0.19"`), which the new validator accepts with no warning. A draft that declares an older version still builds, and the validator's warning that it implements 0.19 is shown among the warnings, as the others are.
- The guide names OWF 0.19 and says that the converter writes prose and leaves the runnable structure of 0.19 (reactions, conditions, actions, `on`, `knows` and `may`, `variants`) to authors and the editor. `references/objects.md` ("Light") explains `light: { day, night }` (halves that differ from `daylight` or from what the place inherits, each inherited on its own; lit by day only is just `daylight`).
- Depends on `openworld-core` 0.16.0 and `openworld-validator` 0.14.1 (were 0.12.0 and 0.10.0), both exact. No change to the scripts was needed.
- The tests build their drafts at version 0.19.

## 0.5.0 — 2026-12-27

No change to the format.

- **5e keys on traps**: the guide (`references/objects.md`, "D&D 5e data in `ext`") now defines the keys the converter writes in a D&D 5e world, under the world's own namespace (`ext.dnd5e` in a `dnd5e` world, `ext.dnd5e-2024` in a `dnd5e-2024` world, as SPEC 16.2 has it), so a host can apply a trap's damage and conditions directly: `damage` (`"4d10 bludgeoning"`, or a list), `on_save` (`none`: a passed save avoids the damage and the condition; `half`: half damage, condition avoided), `condition` (a 5e condition, or a list) and `ability` (`str` to `cha`; the DC stays in `save`). They describe what a failed save does, are written only when the source gives them, and the prose `effect` stays. `hp` stays on creatures and NPCs. `SKILL.md` points to the section.
- `build` warns (not an error) for a trap's 5e keys with an unknown key (`hp` included), a `damage` that is not `<NdM[+K or -K]> <type>` with a known damage type, an unknown `condition`, an `ability` outside the six, an `on_save` other than `half` or `none`, or an `on_save` on a trap with no `save`.

## 0.4.0 — 2026-12-26

No change to the format.

- **Catalog hints, clean names, rarity**: the skill now tells the model to write `catalog` (`<catalog>:<English name as a slug>`, e.g. `dnd5e:werewolf`) on every creature of a mob, every NPC with a stat block and every standard item or offer; to keep profiles and hit points out of names (hit points that differ go in `ext.<system>.hp`); to write magic items built on a generic entry as that entry with the base item or spell in `ext` (`dnd5e:armor-plus-2` with `base: plate armor`, `dnd5e:spell-scroll` with `spell: fireball`); to give every magic item a `rarity` and no mundane one; and to mark what is special to the adventure with its own prefix (`tgt:icon-of-dawn`). `references/objects.md` has the rules and an example.
- `build` warns for each name with a profile in brackets (a number and `hp` or `pv`), and for each loot item (offers have no `rarity`) with no `rarity` that is on a generic entry, has a base or a spell, or has a name saying it is magic (`+1`, or a word such as magic, magique, mágica, magisch, magiczny). It counts the creatures, NPCs and items with no `catalog` (`noCatalog`), and `owf` prints that count with the first names.

## 0.3.0 — 2026-12-26

No change to the format.

- **Short DM notes**: the skill now tells the model to keep each `notes` to about 500 characters, a summary in its own words, with details in the proper objects (`npc`, `mob`, `loot`, `trap`, `event`, `clue`, `document`) and player-facing text in `description`, never the source's paragraphs copied. `build` warns (not an error) for every note over that limit (`NOTE_LIMIT`), naming the object and its length, and counts them after the warnings.

## 0.2.0 — 2026-12-25

Reads and writes OWF 0.16.

- **Several things in one cell**: where two passages, or a passage and a thing, or two things, fall on one cell of a plan, `build` no longer leaves the second one out. From version 0.16 it writes a legend list (`X: [a, b]`), reuses a list that already names the same ids, and the wall is drawn open. Two passages of a list on one side of the cell would make the validator's warning 10, so for those the old note stays (the passage is listed as an exit, its wall drawn closed). A draft that declares a version before 0.16 gets the old behaviour too, as a list is an error there: one thing per cell, and a thing gives way to a passage.
- `draw` reads legend lists: each passage of a list is drawn on all its cells (also an opening named under a plain key and a list key), and a thing in a list is drawn as a thing, not as a passage or as one thing named "a,b".
- The guides name OWF 0.16: `references/objects.md` (its example `world.yaml` says `version: "0.16"`) and `references/maps.md` (shared cells).
- Depends on `openworld-core` 0.12.0 and `openworld-validator` 0.10.0 (were 0.10.0 and 0.9.0), both exact.

## 0.1.0 — 2026-12-22

First listing of the plugin in the Claude plugin marketplace. No change to the format.

- The tools of the skill are the npm package `openworld-converter` (was a private folder of scripts): `ruler`, `build` and `draw`, as the commands `openworld-converter` and `owf`. The skill runs them with `npx --yes --ignore-scripts openworld-converter@0.1.0`, at that exact version, which a test keeps equal to `package.json` and to the plugin's version. The package pins its direct dependencies to exact versions in `package.json`; what they depend on follows their own ranges. No install script runs. The skill no longer installs anything into its own folder.
- Release by tag: `.github/workflows/release.yml` runs the tests, publishes with npm trusted publishing and provenance, and creates the GitHub release with the notes of this file.
- The skill's folder has its own `README.md` (what it needs, how to install and use it, and exactly what it runs, sends and downloads) and `LICENSE`.
- An icon for the listing: `.claude-plugin/icon.svg` and `icon.png` (512 × 512).
