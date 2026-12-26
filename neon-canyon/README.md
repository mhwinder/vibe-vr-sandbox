# NEON CANYON

An endless neon runner for **Meta Quest 3**: you ride forward forever down a windswept black
canyon over a cyber ocean, and all you can do is strafe and jump. It's in the spirit of
90s endless runners, with a synthwave look.

![The canyon](docs/hero.jpg)

| Glass Causeway | The cliff ahead | Neon Cave |
|---|---|---|
| ![Causeway](docs/causeway.jpg) | ![Cliff](docs/cliff.jpg) | ![Cave](docs/cave.jpg) |

| Sunken Gorge | Obsidian Forest | Cyber Grotto |
|---|---|---|
| ![Gorge](docs/gorge.jpg) | ![Forest](docs/forest.jpg) | ![Grotto](docs/grotto.jpg) |

![In VR](docs/vr.jpg)

| Spike Drop | Cyber Forest | Undersea |
|---|---|---|
| ![Spike drop](docs/spikes.jpg) | ![Cyber forest](docs/trees.jpg) | ![Undersea](docs/reef.jpg) |

| Magma cave | Motherboard cave | Looking up in the forest |
|---|---|---|
| ![Magma](docs/lava.jpg) | ![Motherboard](docs/circuit.jpg) | ![Canopy](docs/canopy.jpg) |

| Lightning storm | Haze |
|---|---|
| ![Storm](docs/storm.jpg) | ![Haze](docs/haze.jpg) |

| Cave-in | Blackout |
|---|---|
| ![Cave-in](docs/cavein.jpg) | ![Blackout](docs/blackout.jpg) |

| A later hue cycle | Boosting |
|---|---|
| ![Hues](docs/hues.jpg) | ![Boost](docs/boost.jpg) |

One of the experiments in the [Vibe VR Sandbox](../README.md). Its intro page is
[`about.html`](about.html). There's no build step: `index.html`, ES modules in `src/`, and the
sandbox's three.js in `../vendor/`.

**Play:** https://mhwinder.github.io/vibe-vr-sandbox/neon-canyon/ in the Meta Quest Browser,
then ENTER VR. Bump `BUILD` in `src/config.js` on each change you want to test.

## Rules

- You only move forward, and the speed climbs from 17 m/s (61 km/h) to 40 m/s (144 km/h) over
  the first ~6 km.
- Scraping a wall or column from the side bumps you off it. A fresh bump slows you 10%;
  sliding along a wall you're already touching costs nothing.
- Hitting a face head on ends the run. A face you clip by less than 38 cm only nudges you
  aside, and a ledge you clip by less than 45 cm pops you up onto it.
- Spikes, lightning fires and rubble end the run, and so does falling off the track.
- **Vibe.** A gauge that starts full and is always draining: 1% a second at the start, rising to
  2% at top speed, where crystals also come faster. Every cyan crystal you let go by costs another
  20%, every crystal you collect gives some back (cyan and green 10%, gold 25%), and at zero you're
  out. The music goes muffled as it runs down. Cyan crystals are always on the safe lane.
- **Boost.** Green crystals fill the gauge, up to three. Fire it whenever there's one or more in it,
  and it uses them all: 1 second for one crystal, 2.3 for two, 4 for three. You go at 1.5× speed,
  smash through columns and spikes and glide over gaps. You're steered round walls, and your vibe
  is safe: no drain, and missed crystals don't count. The shield holds until you're back at normal
  speed with floor in front, then goes off as a shockwave that clears the pillars and spikes just
  ahead (1.1 seconds' worth after a full boost).
- **Saving up pays.** Small boosts also slow down faster and have a shorter shockwave, so the track
  you cover shielded scales the same way: a full boost gets you 3.9 times as far as a single, at
  the start (112 m against 28) and at top speed (278 m against 71).
- Score is metres travelled plus crystals: 100 each, 250 for gold, and a multiplier (up to ×5)
  that climbs every 4 crystals and resets when you miss a cyan one.
- About 13 crystals per km: 8 cyan, 3 green, 2–3 gold. Missing green or gold ones is free.

## Track styles

The track is built a row at a time (rows are 4 m), 240 m ahead of you. Every 1000 m the style
changes, and difficulty (width, column density, how often gaps and spike rows come) ramps with
total distance. All the numbers are in `src/track.js`.

| Sector | Style | What's in it |
|---|---|---|
| 1, 7, 13… | **Ashen Canyon** | Deep walled corridor that steps left and right, with wall faces jutting into your path (outlined in cyan). Columns, spike strips, gaps |
| 2, 8, 14… | **Glass Causeway** | Narrow open strip over the ocean, no walls. It wanders in small steps and forks into a side strip of gold crystals and spikes. More gaps |
| 3, 9, 15… | **Neon Cave** | A cliff rises over the horizon, blots out the sun and swallows you. Rock spikes up from the floor and down from the roof, spike strips, gaps |
| 4, 10, 16… | **Sunken Gorge** | A ledge along each wall with the sea between: see below |
| 5, 11, 17… | **Obsidian Forest** | Wide floor with rails you can bump along, and dense black obelisks |
| 6, 12, 18… | **Cyber Grotto** | A cave with the sea let in, on the left, the right, down the middle or both sides: see below |

**The gorge** runs in stretches (`Gorge` in `track.js`). *Jump*: the sea is 5 m wide and you can
jump across. *Wide*: it's 9.6 m, with platforms on piers down the middle. *Broken*: one ledge has
fallen in (only ever straight after a stretch where you could cross). *Deck*: a bridge from wall
to wall. The safe lane, and so the cyan crystals, keep to one ledge and change sides on decks.

**The grotto** changes its shoreline every few seconds (`GROTTO` in `track.js` lists the layouts).
You can always walk it: the next stretch starts only once the safe lane stands on rock that's in
both. You can also jump the 5 m middle channel, or use the stepping stones across the open side.
The sea stands higher in there, and throws rippling light on the rock (`FLOOD` in `world.js`).

**The caves** keep every hanging tip at least 5.2 m up, so your head stays clear even mid-jump.

**Always passable.** Each generator carries a *safe lane*: a line through the track that
never moves sideways faster than half your strafe speed. Columns and partial spike strips
are never placed on it, and canyon steps only happen if the lane fits through both the old
and the new corridor. Full-width hazards (gaps, spike rows) get clear rows before them and a
clear landing zone after, both scaled to the speed (at 40 m/s a jump carries you ~29 m).
`?auto` turns on an autopilot that follows the lane. See Testing.

**Adding a style:** write a generator like the ones in `track.js` (a `name`, a `hue`, `walls: true`
if you can't leave the corridor, and `row()`) and add it to `GENS`. Sectors and hue cycles follow.

## Surroundings, caves and weather

Separate layers over the **zone** you're on: the **surroundings** off the track, what the **caves**
are made of, and the **weather**. The first trip round the six zones is plain: open sea, bare rock, clear sky. After that they're
drawn from shuffled bags (`src/vary.js`), so everything turns up, and the banner names them:
"GLASS CAUSEWAY · CYBER FOREST · STORM".

| Surroundings | What's down there |
|---|---|
| Open sea | The cyber ocean, 6 m down |
| **Spike Drop** | A 58 m drop to jagged rock spikes in a red glow, a few of them reaching up past you. Embers |
| **Cyber Forest** | Giant sequoias, 6–12 m thick, rising out of a green mist and lost in a canopy of limbs and leaves over the track. Ferns, fireflies |
| **Undersea** | You're on the sea bed: coral, swaying weed, fish and jellyfish, with the ocean's surface overhead |

They're drawn per region, the run of zones between two caves: canyon and causeway share one, gorge
and forest the next. The swap happens while you're in the cave, so you never see it. They only change
the look: gaps are the same width whatever is below.

| Caves | What they're like |
|---|---|
| Bare rock | The Neon Cave and the Cyber Grotto as they always were |
| **Magma** | Black rock split by glowing cracks, lava running down the walls, cinders in the air. The grotto's sea is lava |
| **Motherboard** | Circuit boards with pulses running along the traces, chips and gold pins on the walls, capacitors for columns, and falling 1s and 0s |

Both caves can be any of them, drawn per cave. The second trip always has one Magma and one Motherboard. In
these two, the gaps drop to the cave's own sea, whatever is outside. They only change the look too:
rock, tips and columns are where they'd be in bare rock, and have the same hit boxes.

- **Haze** (`SKY.hazeSecs`) cuts the view to about 3 seconds at your speed, never under 80 m.
- **Storm.** Every second or two a bolt hits the track. First a ring closes in on the spot under a
  flickering thread of light, for 0.75 s; then it strikes, a bit over 2 seconds ahead of you, and
  leaves a strip of neon fire. The fire uses the spikes' hit box, so you jump it the same way, and
  boosts smash it. Spikes come over the horizon 6 or more seconds ahead, so this is the quick test.
  Half the bolts aim at you. `Track.strikeSpot` turns down any spot you couldn't get past: a fire
  on the safe lane needs clear floor for the run-up and the landing. Flashes light the
  sky at most three times a second.

Caves have the same two under rock, drawn separately (on the second trip, one of each):

- **Blackout** (`SKY.darkSecs`). A second into the cave the lights fail. That leaves your lamp, the
  neon edges and 2.5 seconds of view, never under 65 m. Every 3 to 5 seconds a pulse of light runs off
  down the cave and shows its shape, further than you could otherwise see.
- **Cave-in** (`src/cavein.js`). Dust pours from the roof and a ring closes in on the spot for a second;
  then rock comes down, a bit over 2 seconds ahead of you, and stays on the track as rubble with the
  spikes' hit box. It uses the storm's `strikeSpot`, so there's always a way past, and boosts smash it.
  The trickles of dust along the walls are harmless.

**Adding surroundings:** a name in `SURROUNDINGS` (`vary.js`), an entry in `KINDS` and a method of
the same name in `surroundings.js` that fills one 10 m cell with `put()`.

**Adding a cave:** a name in `CAVES` (`vary.js`), and in `caves.js` its light (`CAVE_LIGHT`), how the
rock is painted (`CAVE_PAINT`) and what's in the air (`CaveAir`).

## Look

- **Hue cycles.** Each time round the six styles, every colour in the world turns round the
  colour wheel (`CYCLE_HUES` in `track.js`, one number per cycle; the first is the original
  look). Each style can also have its own `hue` on top. It's one shared shader uniform (`HUE` in
  `world.js`) that sand, neon, sky and ocean all use, and it glides over about two seconds. Crystals,
  spikes and the ship keep their colours, so they always mean the same thing.

- **Glitter sand.** One `MeshStandardMaterial` for floor, walls and columns, drawn as a single
  instanced mesh of stretched boxes. Its normal and roughness maps are generated at startup:
  wind ripples, random grains, and 6% mirror-smooth tilted "glint" facets that catch the low
  sun and the neon. Because the boxes are stretched, it's textured by world position, and
  vertical faces get horizontal strata.
- **Painted caves** (`caves.js`). Magma and Motherboard are painted by the sand's own shader, from two
  textures drawn at startup, between the cave's two ends. So you can see the glow in the mouth as
  you ride up. The floor stays dark, so crystals and spikes stand out. Lava stays orange in every
  hue cycle.
- **Sequoias** (`sequoias.js`). Fluted trunks and gnarled limbs in lit bark, and layers of unlit
  leaf sheets, cut out of one drawn picture, with the low sun coming through them. No trunk stands
  within 2.8 m of the track, and no limb comes lower than 17 m. Above 24 m it all fades into murk.
- **Cyber ocean.** A shader plane following you: summed sine waves, a neon grid with pulses
  travelling along it, and the sun's glint.
- **Obelisks and rock** (`loft` in `world.js`). Tapered obelisks and rough six-sided spikes, each
  a solid plus a frame of neon bars, instanced.
- **Depth on the cheap.** The canyon and gorge have a second layer of 24–42 m walls behind the
  first, one big block per side every 8 m.
- **The cliff** (`Cliff` in `world.js`) isn't part of the track rows: the track is planned 600 m
  ahead but drawn 240 m ahead, so the cliff can stand in the right place from far off. In the
  cave the sun goes out, the fog closes in and your lamp gets brighter.
- **Synth sky.** A striped sun low on the horizon dead ahead, so walls and columns are
  silhouettes and the floor sparkles toward it. The sky also feeds the reflections (PMREM).
- **Neon.** Edges are thin unlit boxes in one instanced mesh: cyan floor edges, orange lips at
  every drop-off, purple wall tops, magenta column edges, red spike lines.
- **Wind.** Streaks of blowing sand cross the canyon, and the wind sound gusts with your speed.
- **Music.** A small WebAudio synthwave sequencer (A minor, F, C, G at 104 BPM). The drums and
  bass come in when you run, and the arp brightens each sector.

The whole scene is about 12–35 draw calls and 35–140k triangles per eye (the caves and undersea are
the heaviest, with 167k for a moment coming out of the grotto into the sea; the forest is 35–72k, but its leaves cover the view several layers deep).

## VR

- Standing, `local-floor`. You ride a hover sled. The rig moves you; your head is free.
- **Lean to strafe:** your head's sideways offset from where it was when the run started
  (7 cm dead zone, full strafe at 25 cm). B / Y re-centres it, and the dashboard.
- **Hop to jump:** your head rising faster than 1.1 m/s.
- **Squeeze a grip** to boost, with one or more green crystals in the gauge.
- **Punch crystals:** neon rings on your hands collect any crystal within 40 cm.
- Both options are checkboxes on the start card, saved in `localStorage`.
- Haptics on jumps, bumps, landings, crystals and crashes. A message board ahead shows sector
  banners and game over.
- **The dashboard** has the score and gauges and widens to fit the numbers. It sits close and low,
  85 cm from your eyes and 42° down, at the bottom edge of your view when you look straight ahead.
  It's placed from your own height and spot when a run starts (`VR.dashDown`, `dashAway`, `dashWidth`).

## Code

```
index.html        start card, HUD, touch buttons, import map
about.html        the intro page for the hub
src/config.js     BUILD stamp and feel-tuning numbers (player box, forgiveness, vibe, boost, VR options)
src/track.js      the generators, safe lane, events, and the speed / difficulty curves
src/world.js      glitter sand, sky, ocean, and the instanced track view
src/vary.js       which surroundings, caves and weather come when
src/surroundings.js  the spike drop, cyber forest and undersea
src/sequoias.js   the forest's trunks, limbs, leaves and ferns
src/caves.js      the magma and motherboard caves: paint, light, chips, cinders, 1s and 0s; blackouts
src/cavein.js     dust, falling rock and rubble
src/storm.js      lightning bolts, their warnings, and the fires
src/sprites.js    glowing particles that move on the GPU (fire, embers, cinders, digits)
src/fx.js         particles, wind streaks, flash, VR text panels, the ship, hand rings
src/input.js      XR controllers, keyboard, gamepad, touch
src/audio.js      sequencer, wind and sound effects
src/main.js       physics, game states, camera, HUD, the frame loop
```

The physics resolves one axis at a time against the boxes of the rows around you: sideways
first (push out, so it's a bump), then up and down (land / hit your head), then forward (a
hit here is head-on). It takes several substeps a frame so nothing is skipped at speed. The
world origin shifts back every 400 m to keep floats precise. All the world-space patterns
repeat every 400 m, so the shift doesn't show.

## URL options

| Option | What it does |
|---|---|
| `?play` | Skip the start card and start running |
| `?idle` | With `?play`: wait at the start line |
| `?seed=N` | A fixed track |
| `?sector=N` | Start at sector N (the start card has a list too). These runs don't set a best |
| `?around=X` | Hold one set of surroundings: `sea`, `spikes`, `forest` or `reef`. Also on the start card; sets no best |
| `?cave=X` | Hold one kind of cave: `rock`, `lava` or `circuit`. Same |
| `?weather=X` | Hold one kind of weather: `clear`, `haze` (`blackout` in caves) or `storm` (`cavein` in caves). Same |
| `?auto` | Autopilot along the safe lane, firing full boosts (`?auto=1` or `2`: with that many crystals, `?auto=noboost`: never) |
| `?stats` | fps and draw calls in the desktop HUD |
| `?fb=0.8` | Render VR at 80% resolution |

## Testing

`window.__canyon` has `sim(seconds)` (runs the game at 60 Hz without drawing),
`restart(seed)`, `teleport(metres)`, `state` and `P` (the player). With `?auto`,
`sim()` is a quick soak test of the generators: 24 seeds × 600 s all got through 21 km
without boosts. With them, 20 did: a boost can leave you on the gorge's other ledge, where the
autopilot doesn't dodge. In non-stop storm runs of 45 s, 5 of 439 ended in a fire starting from sector
11, and 279 of 1,133 from sector 1. Every fire had open floor beside it: at low speed the autopilot
drifts some 30 cm off its line and clips the edges. Holding each kind of cave in turn, 14 seeds × 300 s
covered 129–137 km a time. The one crash was the autopilot clipping an obelisk in the gorge.

In 4,974 passes through a cave-in, 65,179 rockfalls all landed at least 2.06 seconds ahead, and none
blocked the way. 126 passes ended in rubble, the autopilot clipping an edge as it does with fires.

The vibe drain was set with an autopilot that skips crystals at random (12 seeds, 200 s each).
Missing 15% of them, about half the runs were still going at 5.5 km. Missing 30%, the typical run
ended at 3 km, and missing half, under 1 km. It fired 547 one-crystal boosts over 232 km without
dying.
