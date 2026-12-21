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

So the sheet held **eight** textures. The **title text** is a separate 128×128 texture in four
greys (`title.png`), drawn over the 3D corridor on the title screen. The "monster" is the
shadow shape: the ghost you chase and the red section's monster. The treasure chest was built in
code and uses the one wood texture.

## Sounds (`audio/`)

A maxmod sound bank with 79 slots and 2 songs (music by Delorean):

- `module-0.mas`, `module-1.mas`: the two songs, in maxmod's own module format. Not playable as
  they are; they need converting (to .it or .xm) or recording from an emulator.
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

## Not used

The ROM's small file system holds three Quake 2 models (`deco02.md2`, `demo0102.md2`,
`test.md2`) left over from other projects (a skater, a warehouse); they weren't extracted.
