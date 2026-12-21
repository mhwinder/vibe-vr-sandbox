# Final Twenty Leagues VR

A VR port of **Final Twenty Leagues**, a choose-your-path roguelike for Garmin watches (repo
`mhwinder/final-twenty-leagues`, Monkey C). For **Meta Quest 3** and desktop.

![Watch screens: the map, the title menu, a fight](docs/hero.jpg)

One of the experiments in the [Vibe VR Sandbox](../README.md). Its intro page is
[`about.html`](about.html). **Status:** project page only; the game isn't built yet.

- The pictures in `docs/` are the watch game's screens, rendered by its `tools/preview.py`
  (stand-in font, not the Garmin one) over blurred vistas from `data/images/vista/`.
- The game is data-driven: content is JSON in the watch repo's `data/` (schema in its
  `SCHEMA.md`). The plan is for this port to read that same data. How it gets here is still
  open: the watch repo is private, so this public Pages site can't fetch from it directly.
  See `TODO.md`.
- Art and writing are the watch game's, under CC BY-NC 4.0 (its `LICENSE-CONTENT.md`).
