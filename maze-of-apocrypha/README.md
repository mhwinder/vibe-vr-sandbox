# Maze of Apocrypha

A feel-first remake of a 2010 Nintendo DS homebrew game: a first-person maze that builds itself
around you as you walk and forgets itself behind you. For **Meta Quest 3** (head look + stick)
and desktop (WASD + mouse look).

![The DS original's title screen](docs/ds-title.jpg)

One of the experiments in the [Vibe VR Sandbox](../README.md). Its intro page is
[`about.html`](about.html). **Status:** project page only; the game isn't built yet.

- **The DS original:** [video on YouTube](https://www.youtube.com/watch?v=1BF_MIhtEFE) ·
  [GameBrew page](https://gamebrew.org/wiki/Maze_of_Apocrypha). First place, Drunken Coders
  Winter 2010 coding compo.
- **[DESIGN.md](DESIGN.md):** goals, the owner's decisions, the feel, the original algorithm and
  gimmicks, and brainstorming proposals for free look and free movement, with open questions.
- **[notes/2011-code-review.md](notes/2011-code-review.md):** review of the ~2011 JavaScript
  prototype: tile codes, how its generator works, the sideways bug, and mapping its
  coordinates onto three.js.

## The original game

- **[original-release/](original-release/):** the DS ROM and the walkthrough from the 2010
  jam release.
- **[original-assets/](original-assets/README.md):** its textures, sounds and script, pulled out
  by `tools/extract-rom.py`. The whole script, by section with its three hints, is in
  [original-assets/script.md](original-assets/script.md).

## Still to bring in

- The original jam zip, as submitted.
- `original-2011-js/`: the ~2011 prototype (the zip from the brainstorm; `scripts/map.js` is missing from it).
- `tools/sim-2011-generator.js`: the headless simulator the code review's numbers came from.

## Layout (planned)

```
index.html        the game (a placeholder for now), with its own ENTER VR
src/config.js     tuning numbers and BUILD
about.html        intro page for the hub
docs/             pictures: ds-title.png is the DS top screen (from GameBrew's screenshot),
                  ds-title.jpg the same at 16:9; hero.jpg, dead.jpg are three.js mock-ups
DESIGN.md         design notes
notes/            the 2011 code review
original-release/ the 2010 DS ROM and walkthrough
original-assets/  textures, sounds and script from the ROM
tools/            extract-rom.py
```
