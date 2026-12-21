# Models found in the ROM

Three Quake 2 (`.md2`) models sat in the ROM's small file system. Nothing in the game's code
opens them: they were carried on the cart, never loaded. They come from an earlier project,
"project vandal", a DS skater game.

## The skater (`skater-test.md2`, `test.md2` in the ROM)

![The skater's 99 frames](skater.gif)

- 349 vertices, 330 triangles, **99 animation frames** (named `frame_1` to `frame_99`).
- Frames 1–40: an idle loop, two cycles of a weight-shifting sway.
- Frames 41–84: a lean with one leg forward (a glide or a push).
- Frames 85–99: a high kick.
  The one clean break in the motion is between frames 40 and 41; the other boundaries are read
  from the pictures.
- **No texture.** MD2 files never hold their skin, only its file name:
  `…e concepts/project vandal/ds_skater.pcx`, 256×256, and that file isn't in the ROM. The UV
  mapping is intact, so a new skin can be painted on it: `skater-uv.png` is the layout (at 2×).
- No skateboard in the mesh.

`skater-frames.png` shows all 99 frames from the side.

## The others

- `warehouse-demo0102.md2`: a wall with a ledge, 28 triangles; its skin was
  `warehouse.pcx`, 128×128 (also not in the ROM). A skate-level piece.
- `deco02.md2`: a 108-triangle prop on a 512×256 skin (`players/deco02/deco1.png`).

three.js loads `.md2` directly with its `MD2Loader` (`three/examples/jsm/loaders/MD2Loader.js`),
morph targets and all.
