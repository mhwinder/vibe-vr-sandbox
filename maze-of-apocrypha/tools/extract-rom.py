#!/usr/bin/env python3
"""Extract the textures, sounds and script from the Maze of Apocrypha DS ROM.

    python3 tools/extract-rom.py original-release/maze_of_apocrypha.nds original-assets

Needs Pillow (pip install pillow). Everything is built into the ARM9 program
(devkitPro's data/ folder, so no file names); the offsets below were found by
looking at the data and are confirmed by the program's own pointers to them.

What comes out:
  textures/sheet.png        the 256x256 texture sheet: 8 textures of 64x64 on top,
                            their labels (drawn in the sheet) underneath
  textures/<name>.png       each 64x64 texture
  textures/title.png        the 128x128 title-text texture (4 greys)
  audio/NN-*.wav            every non-empty sample in the maxmod sound bank
  audio/module-N.mas        Delorean's two songs, in maxmod's own module format
  audio/samples.csv         index, format, rate, length, loop of every sample
  script-raw.txt            every text block, in the order it's stored
"""
import csv, os, struct, sys, wave
from PIL import Image

# Offsets in arm9.bin (the program is loaded at 0x02000000).
SHEET_PAL, SHEET = 0x29078, 0x29480   # 256-colour palette (149 used), 256x256 8-bit
TITLE_PAL, TITLE = 0x39488, 0x394AC   # 16-colour palette (4 used), 128x128 4-bit
SOUNDBANK = 0x3B4B0                   # maxmod sound bank: "*maxmod*" header
SCRIPT = (0x2436F0, 0x2443B9)         # '#'-terminated text blocks, 32 columns a line

# The sheet's layout, as labelled in its bottom half.
CELLS = [["monster", "wall", "tree", "snow-flakes"],
         ["ceiling", "floor", "treasure", "snow"]]


def arm9(rom):
    off, _, _, size = struct.unpack_from("<4I", rom, 0x20)
    return rom[off:off + size]


def bgr555(v):
    return ((v & 31) * 255 // 31, ((v >> 5) & 31) * 255 // 31, ((v >> 10) & 31) * 255 // 31)


def palette(b, at, n):
    return [c for v in struct.unpack_from("<%dH" % n, b, at) for c in bgr555(v)]


def textures(b, out):
    os.makedirs(out, exist_ok=True)
    sheet = Image.frombytes("P", (256, 256), b[SHEET:SHEET + 0x10000])
    sheet.putpalette(palette(b, SHEET_PAL, 256))
    sheet = sheet.convert("RGB")
    sheet.save(f"{out}/sheet.png")
    for r, row in enumerate(CELLS):
        for c, name in enumerate(row):
            sheet.crop((c * 64, r * 64, c * 64 + 64, r * 64 + 64)).save(f"{out}/{name}.png")
    pal = palette(b, TITLE_PAL, 16)
    title = Image.new("P", (128, 128))
    title.putdata([(b[TITLE + i // 2] >> (4 * (i & 1))) & 15 for i in range(128 * 128)])
    title.putpalette(pal + [0] * (768 - len(pal)))
    title.convert("RGB").save(f"{out}/title.png")


def audio(b, out):
    os.makedirs(out, exist_ok=True)
    nsamp, nmod = struct.unpack_from("<HH", b, SOUNDBANK)
    assert b[SOUNDBANK + 4:SOUNDBANK + 12] == b"*maxmod*"
    offs = struct.unpack_from("<%dI" % (nsamp + nmod), b, SOUNDBANK + 12)
    rows = []
    for k, off in enumerate(offs):
        e = SOUNDBANK + off
        size = struct.unpack_from("<I", b, e)[0]
        if k >= nsamp:
            open(f"{out}/module-{k - nsamp}.mas", "wb").write(b[e + 8:e + 8 + size])
            continue
        # mm_ds_sample: loop start and length in 32-bit words, format, repeat mode,
        # base rate (Hz * 1024 / 32768), pointer; then the sample data.
        lstart, llen, fmt, rep, rate, _ = struct.unpack_from("<IIBBHI", b, e + 8)
        nbytes = (lstart + llen) * 4
        if nbytes < 64:  # empty instrument slots
            continue
        data = b[e + 24:e + 24 + nbytes]
        hz = rate * 32
        bits = 8 if fmt == 0 else 16
        if bits == 8:
            data = bytes((x + 128) & 255 for x in data)  # WAV 8-bit is unsigned
        n = nbytes // (bits // 8)
        kind = "instrument" if bits == 8 else "sfx"
        name = f"{k:02d}-{kind}-{hz}hz-{n / hz:.2f}s.wav"
        with wave.open(f"{out}/{name}", "wb") as w:
            w.setnchannels(1); w.setsampwidth(bits // 8); w.setframerate(hz); w.writeframes(data)
        rows.append([k, name, bits, hz, n, round(n / hz, 3),
                     "loop" if rep == 1 else "once", lstart * 4 // (bits // 8) if rep == 1 else ""])
    with open(f"{out}/samples.csv", "w", newline="") as f:
        csv.writer(f).writerows([["index", "file", "bits", "hz", "frames", "seconds",
                                  "repeat", "loop_start_frame"]] + rows)
    return nsamp, nmod, len(rows)


def script(b, path):
    blocks = b[SCRIPT[0]:SCRIPT[1]].split(b"#")
    with open(path, "w") as f:
        for blk in blocks:
            # Debug strings sit between some blocks, separated by NULs: keep the last piece.
            pieces = [p for p in blk.split(b"\0") if p.strip()]
            if not pieces:
                continue
            t = "".join(chr(x) for x in pieces[-1] if 32 <= x < 127)
            if not t.strip():
                continue
            lines = [t[i:i + 32].rstrip() for i in range(0, len(t), 32)]
            f.write("\n".join(lines).strip("\n") + "\n\n")


def main():
    rom_path, out = sys.argv[1], sys.argv[2]
    b = arm9(open(rom_path, "rb").read())
    textures(b, f"{out}/textures")
    print("sound bank: %d sample slots, %d modules, %d samples written" % audio(b, f"{out}/audio"))
    script(b, f"{out}/script-raw.txt")


if __name__ == "__main__":
    main()
