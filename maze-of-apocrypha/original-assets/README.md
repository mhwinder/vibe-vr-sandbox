# Original assets

Pulled from the 2010 DS ROM (`../original-release/maze_of_apocrypha.nds`) by
`../tools/extract-rom.py`. Run it again to rebuild this folder (needs Pillow):

```bash
python3 tools/extract-rom.py original-release/maze_of_apocrypha.nds original-assets
```

The game was built with libnds, devkitPro and maxmod. Its assets are built into the ARM9
program (devkitPro's `data/` folder), so they have no file names; the offsets are in the script.

## Textures (`textures/`)

One 256×256 sheet with a 256-colour palette (149 colours used). The top half is eight 64×64
textures; the bottom half has their names written in it.

| | | | |
|---|---|---|---|
| monster | wall | tree | snow-flakes |
| ceiling | floor | treasure | snow |

So the sheet held **eight** textures. The game loads it as a **256×128** texture
(`GL_RGB256`, colour 0 transparent), so only the top half reached video memory; the labelled
bottom half stayed in main memory, unused. The **title text** is a separate 128×128, 16-colour
texture (four greys used), drawn over the 3D corridor on the title screen. The "monster" is the
shadow shape: the ghost you chase and the red section's monster. The treasure chest was built in
code and uses the one wood texture. The red death filter was the snow texture, tinted red.

## Memory

The whole ARM9 program, 2.3 MB, is loaded into the DS's 4 MB of main memory at boot, and the
assets built into it come along:

| Part | Size |
|---|---|
| Code and libraries | ~220 KB |
| Texture sheet, its palette, the title texture | 73 KB (32 KB of it the unused labels) |
| Sound bank | **2,042 KB** |
| of which: 16-bit sound effects at 48 kHz (3) | 699 KB |
| 16-bit sound effects at 44.1 kHz (6) | 909 KB |
| 16-bit footsteps at 22 kHz (8) | 95 KB |
| the songs' 8-bit instruments (26) | 331 KB |

So the memory that ran out was most likely main memory, not video memory: textures used about
40 KB of video memory, while the sound bank took half of main memory before the game allocated
anything. Nine sound effects at CD quality or better are 1.6 MB; at 8-bit 22 kHz they'd have
been about 200 KB. The models in the ROM's file system (164 KB) were never loaded, so they only
padded the cart.

## Sounds (`audio/`)

A maxmod sound bank with 79 slots and 2 songs (music by Delorean):

- **The two songs:** Delorean wrote them as 4-channel ProTracker MODs; maxmod packed them into
  its own format (`.mas`). `tools/extract-rom.py` converts them back:
  - `module-0.mod` / `module-0.ogg`: 1:38, one sample (the looping pad in slot 0), 12
    patterns; it loops back to its 9th position.
  - `module-1.mod` / `module-1.ogg`: 3:29, 22 samples, 26 patterns in 40 positions; it ends.
  - The `.mod` files open in any tracker (OpenMPT, MilkyTracker) or player; the `.ogg` files are
    renders of them (libopenmpt, 44.1 kHz) for the web and for listening.
  - Every maxmod effect maps back to a ProTracker one. Two kinds (`E0x` filter, `E3x`
    glissando) don't change the sound in modern players.
  - Render again after changing the converter:
    `openmpt123 --render --output-type wav --no-float module-N.mod`, then
    `oggenc -q 5 module-N.mod.wav -o module-N.ogg`.
- `*-instrument-8352hz-*.wav`: 8-bit samples at the tracker rate, the songs' instruments.
- `*-sfx-*.wav`: 16-bit sound effects: 31–33 at 48 kHz, 65–70 at 44.1 kHz, 71–78 at 22 kHz.
  71–78 look like eight footstep variants. The bell and the scary sounds are among the rest;
  they haven't been listened to and named yet.
- `samples.csv`: every sample's format, rate, length and loop point.

The other 38 slots are empty placeholders.

## Script

- `script.md`: every line of text, sorted into the game's sections with their three hints, next
  to the walkthrough.
- `script-raw.txt`: the same text as stored in the ROM.

## Models (`models/`)

The ROM's small file system holds three Quake 2 models from "project vandal", a skater game:
an animated skater (99 frames, no texture), a warehouse ledge and a prop. The game never loads
them. See [models/README.md](models/README.md).
