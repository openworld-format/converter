# OWF objects

What a draft's YAML files may hold (OWF 0.19). The full specification:
https://github.com/openworld-format/spec/blob/main/SPEC.md

Contents: files · every object · locations · passages · contents · catalog hints · light · checks · templates · sources and
guesses

## Files

- `world.yaml`, once, at the root of the draft:

```yaml
format: openworld
version: "0.19"
world:
  title: The Cave of the Unknown
  system: dnd5e              # or another name; leave out if none
  description: What it is, in a sentence or two. Name the source and its author.
  grid: { size: 10, unit: ft }
```

- Every other `.yaml` file holds objects: one, or several separated by lines of `---`. One file per
  area is quick to write and easy to read.
- Locations, passages and templates are written at the top of a file. Everything else goes in the
  `contents` of what it is in, with no `parent` key. Doors can be written in the map files instead
  (`maps.md`).
- Locations have a `parent`; passages and templates never do. Exactly one location has none: the
  root.
- Quote strings YAML would misread: `"yes"`, `"10"`, and anything starting with `>`, `*`, `&`, `!`
  or containing `: `. Long text goes in a block: `description: |-`.

## Every object

`id` (lowercase, hyphens, unique), `type`, `name`, `parent`, `description` (what the players
perceive, Markdown), `notes` (DM only, a summary of 500 characters at most: see below), `tags`,
`visibility` (`visible`, `hidden`, `dm-only`), `discovery` (a check: how a hidden thing is found),
`presence` ("only at night"), `where` (its spot in the room), `ext`.

`notes` is what the DM needs at the table, in your own words, in about 500 characters at most; `build`
warns about a longer one. Details belong in objects (`npc`, `mob`, `loot`, `trap`, `event`, `clue`,
`document`), what the players perceive in `description`. Never paste the source's paragraphs.

Read-aloud text is a callout:

```yaml
description: |-
  > [!read]
  > Cold air pours from the shaft.

  The shaft is 40 feet deep.
```

## Locations

```yaml
id: cu-guard-room
type: location
name: 12. Guard Room
parent: cave                 # the location it is in
```

| Attribute | |
| --- | --- |
| `access` | `passages` for a building or dungeon, whose rooms are entered by doors; `open` (default) for a region, a town, a square |
| `entry` | for a `passages` location: the room a party arrives in |
| `levels` | floors stacked on one grid, bottom first: `[{ key: cellar, name: Cellar }, …]` |
| `bounded` | `false` for open ground or a natural cave; inherited |
| `ground` | `grassland`, `farmland`, `heath`, `scrub`, `forest`, `hills`, `mountains`, `marsh`, `desert`, `snow`, `water`, `paved`, `difficult`, `shallow-water`, `deep-water`, `impassable` |
| `site` | an icon on its parent's map: `village`, `town`, `city`, `castle`, `tower`, `temple`, `ruin`, `cave`, `mine`, `camp`, `farm`, `port` |
| `group` | `true` for a named whole made of parts (a forest over many hexes) |
| `light` | `bright`, `dim`, `dark`, `daylight`, or `{ day?, night? }` (from 0.19); inherited by the places inside (see "Light") |
| `conditions` | list: `["ankle-deep water", fog]`; never darkness, which is `light` |
| `grid`, `orientation` | `{ size: 5, unit: ft }`, `{ up: n }`; inherited. All rooms of one map share their parent's |

Do not write `shape`, `origin`, `legend`, `terrain`, `footprint` or `level`: `build` does, from the maps.

**A single building or dungeon still needs an outside**, for its front door to lead to. Make the root
an open location with the building in it:

```yaml
{ id: st-orla, type: location, name: St Orla's }                                   # the root: outside
---
{ id: chapel-building, type: location, name: The chapel, parent: st-orla, access: passages, entry: nave }
```

The front door then joins `nave` and `st-orla`.

In a `passages` location every room must be reachable by some passage. Number keyed rooms as the
source does, in the name.

## Passages

```yaml
id: cellar-stairs
type: passage
nature: stairs
a: kitchen
b: cellar
side_a: { direction: down }
side_b: { direction: up }
```

`nature`; `description`; `flow` (`both`, `a-to-b`, `b-to-a`); `closure` (`open`, `closed`,
`locked`, `barred`; a door starts closed); `lock` (a check); `key` (ids of the loot that opens it);
`length` ("half a mile"); `side_a`, `side_b`, each with `direction`, `label`, `description`,
`visibility: hidden`, `discovery`, `revealed_by`.

- `direction` is needed for `up`, `down`, `in`, `out`, and for a place with no map (`n`, `ne`, …).
  On a map it is worked out; leave it out.
- A secret door is hidden on the side it is secret from. Often the other side is plain.
- `revealed_by` is `other-side`, or the id of one `event` that shows it (not a lever or a clue: make
  pulling the lever an event).
- A guard or a trap on a door is in the passage's `contents`.

## Contents

```yaml
contents:
  - id: cu-goblins
    type: mob                          # one creature or a band; unnamed
    name: Goblin sentries
    creatures: [{ name: Goblin, count: 3 }]
    behavior: One runs to warn room 14.
    ext: { bfrpg: { stats: "AC 14, HD 1-1, #At 1", hp: [3, 4, 2] } }
    contents:
      - { id: cu-goblin-purse, type: loot, coins: { sp: 14 } }
  - id: cu-chest
    type: fixture                      # used, not taken: chest, altar, statue, lever
    name: Iron chest
    interactions: Locked. It opens with the key in room 9.
    contents:
      - id: cu-chest-trap
        type: trap
        trigger: opening the lid
        effect: A needle; poison.
        detect: { skill: Investigation, dc: 14 }
        save: "save vs. poison"        # in 5e: { skill: Constitution, dc: 13 }
        resets: false
      - id: cu-chest-loot
        type: loot
        coins: { gp: 120 }
        items: [{ name: Pearl, value: 50 gp, quantity: 2 }]
```

| Type | Its own attributes | Where it may be |
| --- | --- | --- |
| `mob` | `creatures` (required: `name`, `count`, `catalog`, `ext`), `behavior` | location, passage, npc, fixture, loot, event |
| `npc` | one named person: `role`, `goals`, `personality`, `attitude` (`friendly`, `neutral`, `hostile`), `catalog` | location, passage |
| `loot` | `items` (`name`, `quantity`, `catalog`, `rarity`, `value`, `notes`, `ext`), `coins` (`pp`, `gp`, `ep`, `sp`, `cp`), `container`, `light` (a light source) | as mob, or in a mob |
| `trap` | `trigger`, `detect`, `disarm`, `save`, `effect`, `armed`, `resets` | as mob |
| `fixture` | `interactions`, `light` (a light source: see "Light") | as mob |
| `clue` | `content` (required), `targets` (ids it points to) | as mob, or in a mob or document |
| `document` | a thing to hand over: `form`, `text` | as mob, or in a mob |
| `event` | `trigger` (required), `effect`, `repeat` (`once`, `each`); what it brings is in its `contents` | as mob |
| `encounter-table` | `die` ("d6"), `when`, `travel` (`hours`, `chance`; see below), `entries` (`range: 1` or `"2-3"`, `text`, `mob`); or `mode: sequence` without die and ranges | as mob |
| `service` | `offers` (`name`, `price`, `catalog`, `ext`; no `rarity`), `hours` | as mob |

Being inside something means being in its `contents`: the key in the guard's pocket is loot in the
mob. Statistics, hit points and damage go in `ext`, under the name of the game system, in the
source's own terms. A count that is rolled ("2d4 rats") takes the average as `count`, with the dice
in `notes`.

Cases that come up often:

- **A creature in a trap** (the snake in the pit): nothing sits in a trap, so put it in the room,
  with `where: in the pit`.
- **Someone who moves about**: put them in the location that holds all the places they go to, with
  the rest in `presence` and `notes`. Someone who is in one room until something happens is in that
  room, and an event says what changes.
- **A scene that depends on the time or on an action** (midnight at the altar, the alarm): an `event`
  each, with its own read-aloud text, and in its `contents` what it brings.
- **How often wandering monsters are checked while travelling overland** ("check every 4 hours on
  the road, 1 on a d6"): `travel: { hours: 4, chance: "1 in 6" }` on the encounter table of the road,
  the wilderness or whatever holds the ground travelled. One roll per `hours` of travel; `chance` is
  `"<n> in <m>"` with whole numbers, 1 <= n <= m; without `chance` every roll brings an encounter.
  `travel` needs `version: "0.15"` in `world.yaml`. Rules:
  - Only overland travel. Frequencies in a dungeon (every 2 turns, every round, every watch) stay in
    `when`, in the source's words; never convert them.
  - Other dice become odds: "encounter on 11+ on a d12" is `"2 in 12"`; "1-2 on a d6" is `"2 in 6"`;
    "1 on a d6" is `"1 in 6"`; "automatic" or "always" has no `chance`.
  - "Twice a day" is one roll per 4 hours when a day of travel is 8 hours, the length unless the
    source gives another ("a day of 12 hours of marching": 6). "Once a day" is 8 hours.
  - What `travel` cannot say stays in `when`: "only by night", "not on the road", "doubled in the
    marsh". Leave `when` out when `travel` says it all.
  - If in doubt (a frequency per watch or per day of mixed travel and camping, odds that are not a
    single die, no length for the day), leave `travel` out, keep the prose in `when`, and say so in
    `check`.
  - Two tables with `travel` for one place: only the first counts. Give each kind of ground its own
    place, or keep one table.

  ```yaml
  id: road-encounters
  type: encounter-table
  parent: old-road
  name: Encounters on the road
  die: d6
  travel: { hours: 4, chance: "1 in 6" }
  when: Not at night.
  entries:
    - { range: 1, text: Bandits }
    - { range: "2-6", text: A merchant }
  ```

- **Six tombs, one of them empty**: one fixture each when they differ or stand apart on the map, else
  one fixture that says so. Do not choose which one is empty: say so in `check`.

## Catalog hints, clean names, rarity

Where the source makes it clear, tell a host which standard entry each thing is, so it need not guess
from the display name. A hint is `catalog: <catalog>:<slug>`: a short name for the catalog (`dnd5e` for
any 5e catalog, 2014 or 2024; another system gets a short name of its own), then the official English
name as a slug (lowercase, hyphens), even when the world is in another language. `world.system` stays
as the spec says (`dnd5e` or `dnd5e-2024`), and `ext` uses the namespace of the world's system (`ext.dnd5e` in a `dnd5e` world, `ext.dnd5e-2024`
in a `dnd5e-2024` world, as SPEC 16.2 has it).

- **Creatures** in a mob (`creatures[].catalog`), **NPCs with a stat block** (`npc.catalog`) and **items**
  (`items[].catalog`, `offers[].catalog`) that are standard rules entries: `dnd5e:werewolf`,
  `dnd5e:commoner`, `dnd5e:plate-armor`.
- **The name is the name only**: never the profile or hit points in brackets. "Werewolf" with
  `dnd5e:werewolf`, not "Werewolf (Mara, 90 hp)"; a named person is an `npc` ("Mara", `dnd5e:werewolf`);
  "Servant" with `dnd5e:commoner`. Hit points
  that differ from the stat block go in `ext.<namespace>.hp` (a number; the namespace is the world's system). `build` warns about a name with
  brackets holding a number and `hp` or `pv`.
- **A magic item built on a generic entry**: the generic entry is the `catalog`, and the base item or
  the spell goes in `ext`, in English, lowercase: "Harnois +2" is `dnd5e:armor-plus-2` with
  `ext.dnd5e.base: plate armor`; a +2 two-handed sword is `dnd5e:weapon-plus-2`, base `greatsword`; a +1
  sling bullet is `dnd5e:ammunition-plus-1`, base `sling bullets`; a spell scroll is
  `dnd5e:spell-scroll` with `ext.dnd5e.spell: fireball`.
- **`rarity`** on every magic item, and on no mundane one: a host reads an item with no rarity as an
  ordinary object. Use the source's rarity, else the generic entry's, else your best estimate. A
  "magic" gem or ewer still needs one. Offers (`service`) have no `rarity`. `build` warns about a loot item
  with no rarity that has a generic entry, a base or a spell, or a name with `+1` or a word for magic.
- **Special to the adventure** (a unique artifact, a creature with no standard stat block): use the
  adventure as the prefix, a short slug of its title kept the same all through the world
  (`tgt:icon-of-dawn`), so a host knows there is no standard entry to look for. Leave `catalog` out
  when you cannot tell.

`build` counts the creatures, NPCs and items with no `catalog`: a nudge, as a plain NPC or a rope needs none.

```yaml
- id: cave-werewolf
  type: mob
  name: Werewolf
  creatures: [{ name: Werewolf, catalog: "dnd5e:werewolf" }]
  contents:
    - id: cave-werewolf-loot
      type: loot
      items:
        - { name: Plate armor +2, catalog: "dnd5e:armor-plus-2", rarity: rare, ext: { dnd5e: { base: plate armor } } }
        - { name: Scroll of fireball, catalog: "dnd5e:spell-scroll", rarity: rare, ext: { dnd5e: { spell: fireball } } }
        - { name: Rope }                                               # mundane: no rarity
        - { name: Icon of Dawn, catalog: "tgt:icon-of-dawn", rarity: artifact }   # special to the adventure
- id: cave-mara
  type: npc
  name: Mara
  catalog: "dnd5e:werewolf"
  ext: { dnd5e: { hp: 90 } }                                           # differs from the stat block
```

## D&D 5e data in `ext`

The format leaves the keys inside `ext.<system>` to whoever writes them, so this is where the
converter defines them. The namespace is the world's system, as the spec says: `ext.dnd5e` in a
`dnd5e` world (2014 rules), `ext.dnd5e-2024` in a `dnd5e-2024` world (2024 rules). The keys are the
same in both, so a host can apply a trap's damage and conditions without reading the prose.

| On | Key | Value |
| --- | --- | --- |
| `trap` | `damage` | `"<dice> <type>"` such as `"2d10 bludgeoning"` or `"1d6-1 fire"`, or a list of such strings for mixed damage. Type in English, lowercase: acid, bludgeoning, cold, fire, force, lightning, necrotic, piercing, poison, psychic, radiant, slashing, thunder |
| `trap` | `on_save` | what a passed save does: `none` (it avoids the damage and the condition) or `half` (half damage, the condition avoided). Leave it out when the trap has no `save`. A trap with a `save` and no `on_save` is read as `none` |
| `trap` | `condition` | a 5e condition in English, lowercase, or a list: blinded, charmed, deafened, exhaustion, frightened, grappled, incapacitated, invisible, paralyzed, petrified, poisoned, prone, restrained, stunned, unconscious |
| `trap` | `ability` | the ability of the save: `str`, `dex`, `con`, `int`, `wis` or `cha` |
| `npc`, a creature of a `mob` | `hp` | a number, when it differs from the stat block (creatures and NPCs only, not traps) |

`damage` and `condition` describe what happens when the trap goes off and the save, if any, fails.
The DC stays in the format's own `save: { skill, dc }` (the skill in the world's language), so a
host reads the DC there and the ability here. Write these keys only when the source gives them; never
invent a number, a type or a condition. The prose `effect` stays as it is.

```yaml
- id: vault-block
  type: trap
  trigger: lifting the idol
  effect: A block falls from the ceiling.
  save: { skill: Dexterity, dc: 15 }
  ext: { dnd5e: { damage: "4d10 bludgeoning", on_save: half, ability: dex } }
- id: vault-needle
  type: trap
  trigger: opening the lock
  effect: A needle pricks the thief; the poison works.
  save: { skill: Constitution, dc: 12 }
  ext: { dnd5e: { condition: poisoned, ability: con, on_save: none } }
```

`build` warns (it is not an error) about a trap's `ext.dnd5e` or `ext.dnd5e-2024` with another key (`hp`
included), a `damage` that is not `<NdM[+K or -K]> <type>` with a known type, an unknown `condition`, an
`ability` outside the six, an `on_save` other than `half` or `none`, or an `on_save` on a trap with no `save`.

## Light

`light` on a location says how lit the place is, whatever the party brings: `bright`, `dim`, `dark`
or `daylight` (lit by the sun: bright by day, dark by night). The places inside inherit it, so say
it once, high up, and write only the exceptions:

```yaml
id: hollowmere            # the village: daylight, said once
type: location
name: Hollowmere
light: daylight
---
id: hollowmere-cellar     # an exception: dark under a village
type: location
name: Cellar
parent: hollowmere
light: dark
```

- `light`, like `travel`, needs `version: "0.15"` in `world.yaml`: older versions ignore it.
- Only from what the source says or plainly implies: "unlit unless noted" is `dark` on the dungeon;
  an open region or village by day is `daylight`; a glowing fungus grotto is `dim`. A dungeon whose
  text never mentions light stays without `light`, with a `check` on its root saying so. A world with
  no `light` at all is fine. Darkness is never written in `conditions`.
- Lit by day only is just `daylight` (bright by day, dark by night). The object form
  `light: { day, night }` (OWF 0.19) is for halves that differ from `daylight` or from what the place
  inherits, and each half is inherited on its own: a tavern `{ night: dim }` in a `daylight` vale is
  bright by day (from the vale) and dim at night; a place lit only at night is `{ day: dark, night: dim }`.
  Write it only when the source says so.
- **Sources** are objects: a fixture for what stays (a fireplace, a wall lamp, a brazier), a loot for
  what the party may carry off (a lantern on a hook, a torch in a sconce that can be taken). Give one
  only when the text gives it; do not add lamps to make a room look lived in.

```yaml
id: guard-brazier
type: fixture
name: Brazier
light: { source: brazier }   # candle, torch, lamp, lantern, brazier, fireplace or campfire
```

  - `source` gives the usual reach (a candle 5 ft bright, 10 dim; a lamp 15/45; a lantern 30/60; a
    torch, brazier, fireplace or campfire 20/40). Write `bright` and `dim` (distances from the
    source, `dim` at least `bright`, in `ft` or with `unit: m`) only when the source states them.
  - `lit: false` for one that is out at the start: an unlit torch, a cold fireplace, a candle not
    yet lit. A source burns unless the text says otherwise.
  - `fixed: true` for light that cannot be lit or put out: a magical lamp, a sun-crystal, light
    from out of reach.
  - One fixture for a group of identical lamps ("cold blue lamps along the hall"), drawn on every
    cell they stand on (`marks` in the map, `at: "10,4-11,4"`).
- **A source changes nothing in a place whose light is not stated.** When you write sources, give the
  place (or the dungeon above it) its `light` too, even if the source says nothing; add a `check`.

## What the source leaves blank

"Gold", "trap!", "ladder up". Write what is there and no more: a loot with `items: [{ name: Gold }]`
and no amount, a trap with its name alone. A way that leads to somewhere undrawn needs a place to
lead to: make a location with only a name. Each gets a `check` saying what is left to decide.

## Checks

`discovery`, `lock`, `detect`, `disarm`, `save`: either `{ skill: Perception, dc: 15 }` or, for a
system without skills and difficulties, a sentence: `"1 in 6, elves 2 in 6"`. Use the source's own
rule; never convert one system to another unasked.

## Templates

For wandering monsters used by a table: an object with `template: true` and no `parent`, in its own
file; an entry's `mob` names it. An instance in a room has `from: <template id>` and its own id.

## Sources and guesses

`source` goes on every location that comes from a document, and `check` on anything you had to guess or
that the person still has to decide:

```yaml
ext:
  converter:
    source: "p. 67"
    check: "The map shows no door to this room; I put one in the north wall."
```

`build` lists every `check`, which becomes the report. Start those left for
the person with "To decide:". Use it when a reader comparing with the source might disagree: an
unreadable word, a door in an uncertain place, a text and map that disagree. Not for every rounding
of a cave wall, nor for invention the person asked for, except where it could spoil the game: a fight
that may be too hard, an edition of the rules you had to choose.
