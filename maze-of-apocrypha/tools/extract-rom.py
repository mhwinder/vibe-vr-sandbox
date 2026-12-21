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
  audio/module-N.mod        the same songs converted back to 4-channel ProTracker MODs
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

# Sound effects, named from spectrograms (not by ear): see original-assets/README.md.
SFX_NAMES = {31: "bell", 32: "bell", 33: "bell",
             65: "monster-growl", 66: "monster-growl",
             67: "monster-moan", 68: "monster-moan", 69: "monster-moan", 70: "monster-moan",
             **{k: "footstep" for k in range(71, 79)}}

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
    rows, bank, modules = [], {}, []
    for k, off in enumerate(offs):
        e = SOUNDBANK + off
        size = struct.unpack_from("<I", b, e)[0]
        if k >= nsamp:
            mas = b[e + 8:e + 8 + size]
            open(f"{out}/module-{k - nsamp}.mas", "wb").write(mas)
            modules.append(mas)
            continue
        # mm_ds_sample: loop start and length in 32-bit words, format, repeat mode,
        # base rate (Hz * 1024 / 32768), pointer; then the sample data.
        lstart, llen, fmt, rep, rate, _ = struct.unpack_from("<IIBBHI", b, e + 8)
        nbytes = (lstart + llen) * 4
        if nbytes < 64:  # empty instrument slots
            continue
        data = b[e + 24:e + 24 + nbytes]
        if fmt == 0:
            bank[k] = (data, lstart * 4 if rep == 1 else None, llen * 4)
        hz = rate * 32
        bits = 8 if fmt == 0 else 16
        if bits == 8:
            data = bytes((x + 128) & 255 for x in data)  # WAV 8-bit is unsigned
        n = nbytes // (bits // 8)
        kind = "instrument" if bits == 8 else SFX_NAMES.get(k, "sfx")
        name = f"{k:02d}-{kind}-{hz}hz-{n / hz:.2f}s.wav"
        with wave.open(f"{out}/{name}", "wb") as w:
            w.setnchannels(1); w.setsampwidth(bits // 8); w.setframerate(hz); w.writeframes(data)
        rows.append([k, name, bits, hz, n, round(n / hz, 3),
                     "loop" if rep == 1 else "once", lstart * 4 // (bits // 8) if rep == 1 else ""])
    with open(f"{out}/samples.csv", "w", newline="") as f:
        csv.writer(f).writerows([["index", "file", "bits", "hz", "frames", "seconds",
                                  "repeat", "loop_start_frame"]] + rows)
    for n, mas in enumerate(modules):
        open(f"{out}/module-{n}.mod", "wb").write(mas_to_mod(mas, bank, f"maze of apocrypha {n}"))
    return nsamp, nmod, len(rows)


# --- maxmod .mas module -> ProTracker .mod -------------------------------------------
# Both songs were 4-channel ProTracker MODs (maxmod's "old mode" flag) that mmutil
# packed into maxmod's IT-like format; this undoes its conversion (CONV_XM_EFFECT).

def mas_patterns(m, offsets):
    pats = []
    for p in offsets:
        nrows, i, rows = m[p] + 1, p + 1, []
        last = {}
        for _ in range(nrows):
            row = {}
            while m[i]:
                ch = (m[i] & 0x7F) - 1
                L = last.setdefault(ch, {"mask": 0})
                if m[i] & 0x80:
                    i += 1; L["mask"] = m[i]
                i += 1
                mk, cell = L["mask"], {}
                if mk & 1: L["note"] = m[i]; i += 1
                if mk & 2: L["inst"] = m[i]; i += 1
                if mk & 4: L["vol"] = m[i]; i += 1
                if mk & 8: L["eff"] = (m[i], m[i + 1]); i += 2
                for bit, key in ((16, "note"), (32, "inst"), (64, "vol"), (128, "eff")):
                    if mk & bit: cell[key] = L[key]
                row[ch] = cell
            i += 1
            rows.append(row)
        pats.append(rows)
    return pats


S_TO_E = {0x0: 0x0, 0x1: 0x3, 0x2: 0x5, 0x3: 0x4, 0x4: 0x7, 0x8: 0x8,
          0xB: 0x6, 0xC: 0xC, 0xD: 0xD, 0xE: 0xE}


def mod_effect(fx, pm):
    """maxmod/IT effect number and parameter -> ProTracker effect and parameter."""
    hi, lo = pm >> 4, pm & 15
    if fx == 1: return 0xF, pm                       # A: speed
    if fx == 20: return 0xF, pm                      # T: tempo
    if fx == 2: return 0xB, pm                       # B: position jump
    if fx == 3: return 0xD, (pm // 10) * 16 + pm % 10  # C: pattern break (BCD in MOD)
    if fx == 4:                                      # D: volume slide
        if lo == 0xF and hi: return 0xE, 0xA0 | hi
        if hi == 0xF and lo: return 0xE, 0xB0 | lo
        return 0xA, pm
    if fx == 5: return (0xE, 0x20 | lo) if hi == 0xF else (0x2, pm)  # E: porta down
    if fx == 6: return (0xE, 0x10 | lo) if hi == 0xF else (0x1, pm)  # F: porta up
    if fx == 7: return 0x3, pm                       # G: tone portamento
    if fx == 8: return 0x4, pm                       # H: vibrato
    if fx == 10: return 0x0, pm                      # J: arpeggio
    if fx == 11: return 0x6, pm                      # K: vol slide + vibrato
    if fx == 12: return 0x5, pm                      # L: vol slide + tone porta
    if fx == 15: return 0x9, pm                      # O: sample offset
    if fx == 17: return 0xE, 0x90 | lo               # Q: retrigger
    if fx == 18: return 0x7, pm                      # R: tremolo
    if fx == 19 and hi in S_TO_E: return 0xE, S_TO_E[hi] << 4 | lo  # S: extended
    if fx == 24: return 0x8, pm                      # X: panning
    if fx == 27: return 0xC, pm                      # MOD Cxx: set volume
    raise ValueError(f"no MOD equivalent for maxmod effect {fx} {pm:#x}")


def period(note):
    # IT note 48 is ProTracker C-1 (period 856); 60 is C-2 (428) at 8363 Hz.
    table = [856, 808, 762, 720, 678, 640, 604, 570, 538, 508, 480, 453]
    octave, semi = divmod(note - 48, 12)
    p = table[semi]
    return p >> octave if octave >= 0 else p << -octave


def mas_to_mod(m, bank, title):
    oc, ic, sc, pc = m[:4]
    orders = list(m[76:76 + oc])
    o = 276
    soffs = struct.unpack_from("<%dI" % sc, m, o + 4 * ic)
    poffs = struct.unpack_from("<%dI" % pc, m, o + 4 * ic + 4 * sc)
    out = bytearray(title.encode()[:20].ljust(20, b"\0"))
    datas = []
    for k in range(31):
        vol, _, _, _, _, _, _, _, msl = struct.unpack_from("<BBHBBBBHH", m, soffs[k]) if k < sc else (0,) * 9
        data, lstart, llen = bank.get(msl, (b"", None, 0)) if k < sc else (b"", None, 0)
        data = data[:len(data) & ~1]
        if lstart is None:
            ls, ll = 0, 1
        else:
            ls, ll = lstart // 2, llen // 2
        out += bytes(22) + struct.pack(">HBBHH", len(data) // 2, 0, min(vol, 64), ls, ll)
        datas.append(data)
    out += bytes([oc, 127]) + bytes(orders + [0] * (128 - oc)) + b"M.K."
    for rows in mas_patterns(m, poffs):
        for r in range(64):
            row = rows[r] if r < len(rows) else {}
            for ch in range(4):
                c = row.get(ch, {})
                per = period(c["note"]) if "note" in c and c["note"] < 120 else 0
                smp = c.get("inst", 0)
                fx, pm = mod_effect(*c["eff"]) if "eff" in c else (0, 0)
                if "vol" in c and fx == 0 and pm == 0:   # volume column (unused by these songs)
                    fx, pm = 0xC, min(c["vol"], 64)
                out += bytes([(smp & 0xF0) | (per >> 8), per & 0xFF, (smp & 0x0F) << 4 | fx, pm])
    for d in datas:
        out += d
    return bytes(out)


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
