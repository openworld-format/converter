# Updating an existing .owf

`owf upgrade <old>.owf --out <draft>` prints the upgrade notes, then the gaps, one block per kind.
Each line starts with the id of the object (the file is `<draft>/objects/<number>-<type>-<id>.yaml`; keep the numbers, they hold the order). The draft keeps
the floor plans the world already has: it has no `maps/`, so `build` does not cut anything again.

| Kind | What it is | What to write |
|---|---|---|
| `catalog-creatures`, `catalog-npcs`, `catalog-items` | no `catalog` hint (names follow the id) | `catalog: <catalog>:<English slug>` where the source names a stat block or a standard item; leave a mundane item or a plain NPC alone |
| `rarity` | a magic item with no `rarity` | the rarity the source gives; for a generic entry, its `ext.<system>` base or spell too (see `objects.md`) |
| `name-profile` | hit points or a profile in a name | the name alone; the hit points in `ext.<system>.hp` |
| `trap-keys` | an odd key in a trap's `ext.<system>` | the keys of `objects.md` ("D&D 5e data in `ext`"), only what the source gives |
| `long-notes` | a `notes` over 500 characters | a summary in your own words; details go into `npc`, `mob`, `loot`, `trap`, `event`, `clue` or `document` objects, with new ids that start with the parent's |
| `validator` | another warning of the validator | as it says |

The upgrade notes are for the person: report them, and the ones that name a place (stairs against a
wall, places no passage reaches) as things to look at in the editor. If the upgrade took the story
out (a world before 0.7), it is in `<draft>-story.yaml`, beside the folder: say so, and do not put
it back unasked.

Never delete an object, change an id or reorder `contents`. Objects you add get new ids, unique in the world.
