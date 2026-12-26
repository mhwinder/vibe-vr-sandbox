// Procedural track for Neon Canyon.
//
// The track is a sequence of rows, each ROW metres long. Positions use
// "track space": x is left/right, y is up, and s is distance travelled
// (it grows as you go forward). The renderer turns s into world z.
//
// Every SECTION_LEN metres the generator style changes, and the difficulty
// and speed ramp up with total distance.

export const ROW = 4;
export const SECTION_LEN = 1000;
export const SECTION_ROWS = SECTION_LEN / ROW;
export const STRAFE = 9;        // max strafe speed, m/s
export const JUMP_V = 9.5;      // jump launch speed, m/s
export const GRAVITY = 26;      // m/s^2
export const FLOOR_Y0 = -10;    // bottom of the floor slabs (they rise out of the ocean)
const CLR = 1.4;                // half-width kept clear around the safe lane

export function difficulty(dist) { return Math.min(1, Math.max(0, dist) / 7000); }
export const SPEED = { min: 17, max: 40, climb: 0.004 };   // m/s, and m/s gained per metre
export function speedAt(dist) { return Math.min(SPEED.max, SPEED.min + Math.max(0, dist) * SPEED.climb); }

export const C = {
  cyan: 0x00f0ff,
  cyanDim: 0x00a8c0,
  magenta: 0xff2bd6,
  purple: 0x8a5cff,
  orange: 0xff8a1a,
  red: 0xff1f4b,
  gold: 0xffd23a,
  green: 0x4dff5a,
};

// Crystals. Lane crystals come every so many rows, on or right by the safe lane, and every
// few of them is a boost crystal. Gold ones sit in risky spots. About 13 per km in all.
export const CRYSTALS = {
  gapMin: 18, gapMax: 28,   // rows (4 m each) between lane crystals
  boostEvery: 4,            // one lane crystal in this many is a boost crystal
  goldByColumn: 0.022,      // chance of a gold crystal tucked beside a column
};
const KIND_COLOR = { cyan: C.cyan, gold: C.gold, boost: C.green };

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Interval list subtraction: parts of A not covered by B.
function subtract(A, B) {
  let out = A.map(a => [a[0], a[1]]);
  for (const b of B) {
    const next = [];
    for (const a of out) {
      if (b[1] <= a[0] || b[0] >= a[1]) { next.push(a); continue; }
      if (b[0] > a[0]) next.push([a[0], b[0]]);
      if (b[1] < a[1]) next.push([b[1], a[1]]);
    }
    out = next;
  }
  return out.filter(a => a[1] - a[0] > 0.05);
}

// What a strip of spikes (or fire, or rubble) from x0 to x1 hits.
function spikeBox(x0, x1, s) { return { x0: x0 + 0.15, x1: x1 - 0.15, y0: -1, y1: 0.55, s0: s - 0.3, s1: s + 0.3 }; }

function grayHex(v) { const c = Math.round(clamp(v, 0, 1) * 255); return (c << 16) | (c << 8) | c; }

// ---------------------------------------------------------------------------
// Generators. Each builds one row at a time, reading and updating T.st.
// ---------------------------------------------------------------------------

const Canyon = {
  name: 'ASHEN CANYON',
  hue: 0,        // this style's own hue shift in degrees, on top of the cycle's
  walls: true,   // you can't leave the corridor (a boost steers you round the steps)
  row(T, row, d, spd) {
    const st = T.st, rs = st.rowInSec;
    const ramp = Math.min(1, rs / 8);
    const wT = 13.5 - 5 * d;
    st.w += clamp(wT - st.w, -0.5, 0.5);

    const ev = T.eventTick();
    const prevL = st.eL, prevR = st.eR;

    // The canyon steps left and right. Only step if the safe lane still
    // fits inside the new corridor, so there's always a way through.
    let stepped = false;
    if (!st.ev && !ev && st.cool <= 0 && rs > 6 && --st.stepT <= 0) {
      const half = st.w / 2 - 1.8;
      for (let k = 0; k < 8 && !stepped; k++) {
        const sgn = st.cx > 25 ? -1 : st.cx < -25 ? 1 : (T.chance(0.5) ? 1 : -1);
        const nc = st.cx + sgn * T.r(2, 3.5 + 2.5 * d);
        if (Math.abs(nc - st.lane) <= half) { st.cx = nc; stepped = true; }
      }
      st.stepT = stepped ? Math.max(3, T.ri(5, 11) - Math.floor(4 * d)) : 2;
    }

    const eL = st.cx - st.w / 2, eR = st.cx + st.w / 2;
    st.eL = eL; st.eR = eR;
    const [cl0, cl1] = T.laneStep(eL + 1.6, eR - 1.6, spd);

    if (ev !== 'gap') T.floor(row, eL, eR);

    // Walls: two 2 m sub-blocks per side, plus a taller decorative tier behind.
    for (const side of [-1, 1]) {
      const edge = side < 0 ? eL : eR;
      const prevEdge = side < 0 ? prevL : prevR;
      for (let k = 0; k < 2; k++) {
        const s0 = row.s0 + k * 2, s1 = s0 + 2;
        const q = row.i * 2 + k;
        const n = Math.sin(q * 0.23 + st.phase + side * 1.7) * 0.5 + Math.sin(q * 0.071 + side * 3.1) * 0.5;
        const h = Math.max(0.8, (5 + 3.5 * n + T.r(0, 1.4)) * ramp);
        const xa = side < 0 ? edge - 3 : edge, xb = side < 0 ? edge : edge + 3;
        T.sand(row, xa, xb, FLOOR_Y0, h, s0, s1, grayHex(T.r(0.13, 0.22)));
        T.lineS(row, edge - side * 0.04, s0, s1, C.purple, h);
        const h2 = h + (2 + 3 * (n * 0.5 + 0.5) + T.r(0, 2.5)) * ramp;
        const xa2 = side < 0 ? edge - 12 : edge + 3, xb2 = side < 0 ? edge - 3 : edge + 12;
        T.sand(row, xa2, xb2, FLOOR_Y0, h2, s0, s1, grayHex(T.r(0.09, 0.16)), false);
        if (k === 0) T.highWall(row, edge, side, 11, 24 * ramp, 42 * ramp);

        // Outline wall faces that jut into your path after a step: these
        // are the ones that kill you head-on.
        const juts = side < 0 ? edge - prevEdge : prevEdge - edge;
        if (k === 0 && stepped && juts > 0.5) {
          T.neon(row, edge - 0.05, edge + 0.05, 0, h, s0 - 0.05, s0 + 0.05, C.cyan);
          T.lineX(row, Math.min(edge, prevEdge), Math.max(edge, prevEdge), s0, C.cyan, 0.04);
          T.lineX(row, Math.min(edge, prevEdge), Math.max(edge, prevEdge), s0, C.cyan, h);
        }
      }
    }

    T.hazards(row, ev, eL, eR, cl0, cl1, d, stepped, {
      gapP: 0.035 + 0.05 * d, spikeEvP: 0.04 + 0.05 * d,
      colP: 0.3 + 0.5 * d, colMax: 1 + 2.5 * d, sizeMin: 1.1, sizeMax: 1.9, hMin: 5, hMax: 9,
      spikeP: 0.15 + 0.1 * d,
    });
  },
};

const Causeway = {
  name: 'GLASS CAUSEWAY',
  open: true,    // no walls: you can see what's all around
  hue: 0,
  row(T, row, d, spd) {
    const st = T.st, rs = st.rowInSec;
    const wT = Math.max(4, 7.5 - 3.5 * d);
    st.w += clamp(wT - st.w, -0.4, 0.4);

    let ev = null;
    let fork = st.fork;
    if (!fork) ev = T.eventTick();

    let stepped = false;
    if (!st.ev && !ev && !fork && st.cool <= 0 && rs > 4 && --st.stepT <= 0) {
      const half = st.w / 2 - 1.0;
      for (let k = 0; k < 8 && !stepped; k++) {
        const sgn = st.cx > 25 ? -1 : st.cx < -25 ? 1 : (T.chance(0.5) ? 1 : -1);
        const nc = st.cx + sgn * T.r(0.8, 1.6 + 1.2 * d);
        if (Math.abs(nc - st.lane) <= half) { st.cx = nc; stepped = true; }
      }
      st.stepT = stepped ? T.ri(3, 7) : 2;
    }

    const eL = st.cx - st.w / 2, eR = st.cx + st.w / 2;
    st.eL = eL; st.eR = eR;
    const [cl0, cl1] = T.laneStep(eL + 1.1, eR - 1.1, spd);

    // Start a fork: a second strip off to one side, loaded with gold
    // crystals, separated from the main path by open ocean.
    // (Never so late that the sector would end with you still out on it.)
    if (!fork && !st.ev && !ev && st.cool <= 0 && rs > 10 && rs < SECTION_ROWS - 18 && T.chance(0.03)) {
      fork = st.fork = { side: T.chance(0.5) ? 1 : -1, n: T.ri(7, 13), k: 0, w: st.w };
    }

    if (fork) {
      const ow = Math.max(3, fork.w * 0.85);
      const oc = st.cx + fork.side * (st.w / 2 + 2.6 + ow / 2);
      const oL = oc - ow / 2, oR = oc + ow / 2;
      if (fork.k === 0 || fork.k === fork.n + 1) {
        T.floor(row, Math.min(eL, oL), Math.max(eR, oR));
      } else {
        T.floor(row, eL, eR);
        T.floor(row, oL, oR);
        if (fork.k % 4 === 2 && fork.k < fork.n - 1) {
          T.spikes(row, oL + 0.2, oR - 0.2, row.s0 + 2);
          if (fork.k === 2) T.crystal(row, oc, 1.7, row.s0 + 2, 'gold');
        } else if (fork.k === fork.n) {
          T.crystal(row, oc, 0.9, row.s0 + 2, 'gold');
        }
        // No lane crystals beside a fork: taking the side strip shouldn't count as missing them.
      }
      fork.k++;
      if (fork.k > fork.n + 1) { st.fork = null; st.cool = Math.max(st.cool, 2); }
      T.monolith(row, st.cx, 0.35);
      return;
    }

    if (ev !== 'gap') T.floor(row, eL, eR);
    T.monolith(row, st.cx, 0.35);

    T.hazards(row, ev, eL, eR, cl0, cl1, d, stepped, {
      gapP: 0.06 + 0.06 * d, spikeEvP: 0.03 + 0.03 * d,
      colP: 0.12 + 0.2 * d, colMax: 1, sizeMin: 0.8, sizeMax: 1.2, hMin: 3, hMax: 6,
      spikeP: 0.12 + 0.12 * d,
    });
  },
};

const Pillars = {
  name: 'OBSIDIAN FOREST',
  open: true,
  hue: 0,
  walls: true,
  row(T, row, d, spd) {
    const st = T.st;
    const wT = 17 - 3 * d;
    st.w += clamp(wT - st.w, -0.5, 0.5);
    const ev = T.eventTick();

    const eL = st.cx - st.w / 2, eR = st.cx + st.w / 2;
    st.eL = eL; st.eR = eR;
    const [cl0, cl1] = T.laneStep(eL + 1.6, eR - 1.6, spd, 3, 6);

    if (ev !== 'gap') T.floor(row, eL, eR);
    // Low rails you can bump along (taller than a jump, so you can't hop off by accident).
    const rh = 1.9;
    T.sand(row, eL - 1, eL, FLOOR_Y0, rh, row.s0, row.s1, grayHex(0.2));
    T.sand(row, eR, eR + 1, FLOOR_Y0, rh, row.s0, row.s1, grayHex(0.2));
    T.lineS(row, eL - 0.5, row.s0, row.s1, C.magenta, rh);
    T.lineS(row, eR + 0.5, row.s0, row.s1, C.magenta, rh);
    T.monolith(row, st.cx, 0.3);

    T.hazards(row, ev, eL, eR, cl0, cl1, d, false, {
      gapP: 0.02 + 0.02 * d, spikeEvP: 0.03 + 0.04 * d,
      colP: 0.55 + 0.35 * d, colMax: 2 + 3 * d, sizeMin: 1, sizeMax: 2.4, hMin: 6, hMax: 14,
      spikeP: 0.15 + 0.1 * d,
    });
  },
};

const CAVE_CLEAR = 5.2;

// The rock round a cave: walls, roof and hanging spikes. Returns the roof's height.
function caveShell(T, row, eL, eR, prevL, prevR, stepped, seaL = false, seaR = false) {
  const st = T.st, H = 11 + 1.6 * Math.sin(row.i * 0.21 + st.phase);   // the roof, 9.4 to 12.6 m up
  for (const side of [-1, 1]) {
    const sea = side < 0 ? seaL : seaR;   // water at the foot of this wall
    const edge = side < 0 ? eL : eR, prevEdge = side < 0 ? prevL : prevR;
    const span = (a, b) => (side < 0 ? [edge - b, edge - a] : [edge + a, edge + b]);
    const juts = side < 0 ? edge - prevEdge : prevEdge - edge;
    const jut = stepped && juts > 0.5;
    // What you bump into is a plain box at the edge. What you see is a kerb there, a wall set
    // back behind it, and rock spikes filling the space between.
    const [bx0, bx1] = span(0, 8);
    row.solids.push({ x0: bx0, x1: bx1, y0: FLOOR_Y0, y1: 7, s0: row.s0, s1: row.s1 });
    T.sand(row, bx0, bx1, FLOOR_Y0, sea ? -7 : 0.3, row.s0, row.s1, grayHex(T.r(0.08, 0.13)), false);
    T.sand(row, ...span(jut ? 0 : 1, 8), sea ? -7 : 0.3, H + 5, row.s0, row.s1, grayHex(T.r(0.1, 0.16)), false);
    for (let k = 0; k < 2; k++) {
      const w = T.r(3, 4.6), s = row.s0 + 1 + k * 2 + T.r(-0.6, 0.6);
      T.cone(row, edge + side * (w * 0.5 + 0.05), s, sea ? -8 : -0.5, T.r(5, 12) + (sea ? 6 : 0), w, T.chance(0.18) ? C.purple : null, { part: 'foot', edge, side });
      const v = T.r(3, 5.5);
      T.cone(row, edge + side * T.r(-2.4, 0.5), s, H + 1.5, -T.r(3.5, H + 1.5 - CAVE_CLEAR), v, T.chance(0.15) ? C.magenta : null, { part: 'drape' });
    }
    if (jut) {
      T.neon(row, edge - 0.05, edge + 0.05, 0, 5.6, row.s0 - 0.05, row.s0 + 0.05, C.cyan);
      T.lineX(row, Math.min(edge, prevEdge), Math.max(edge, prevEdge), row.s0, C.cyan, 0.04);
    }
  }
  for (let k = 0; k < 3; k++) {
    const x0 = eL + st.w * k / 3, x1 = eL + st.w * (k + 1) / 3;
    T.sand(row, x0 - 0.01, x1 + 0.01, H + T.r(-0.5, 0.8), H + 5, row.s0, row.s1, grayHex(T.r(0.07, 0.13)), false);
  }
  // a lumpy roof
  for (let k = 0; k < 3; k++) T.cone(row, T.r(eL, eR), T.r(row.s0, row.s1), H + 1.2, -T.r(2, 4), T.r(4, 6.5), null, { part: 'lump' });
  // Stalactites. Their tips stay CAVE_CLEAR up, well above a standing player's head mid-jump.
  const n = T.ri(1, 3);
  for (let k = 0; k < n; k++) {
    const len = T.r(1.5, H - CAVE_CLEAR);
    T.cone(row, T.r(eL + 0.3, eR - 0.3), T.r(row.s0 + 0.5, row.s1 - 0.5), H + 1, -(len + 1), T.r(0.9, 2.2), T.chance(0.6) ? C.purple : C.cyanDim, { part: 'tip' });
  }
  return H;
}

const Cave = {
  name: 'NEON CAVE',
  hue: 0,
  walls: true,
  cave: true,    // roofed over: a cliff face stands at each end, and the sky's light goes out
  row(T, row, d, spd) {
    const st = T.st, rs = st.rowInSec, left = SECTION_ROWS - rs;
    if (rs === 0) st.w = 14;   // the full width right from the mouth
    st.w += clamp(14 - 3 * d - st.w, -0.5, 0.5);
    const ev = T.eventTick();
    const prevL = st.eL, prevR = st.eR;

    // Steps left and right like the canyon, but straight at the mouth and the way out,
    // so the cliff faces fit round them.
    let stepped = false;
    if (!st.ev && !ev && st.cool <= 0 && rs > 8 && left > 8 && --st.stepT <= 0) {
      const half = st.w / 2 - 1.8;
      for (let k = 0; k < 8 && !stepped; k++) {
        const sgn = st.cx > 25 ? -1 : st.cx < -25 ? 1 : (T.chance(0.5) ? 1 : -1);
        const nc = st.cx + sgn * T.r(1.5, 3 + 2 * d);
        if (Math.abs(nc - st.lane) <= half) { st.cx = nc; stepped = true; }
      }
      st.stepT = stepped ? T.ri(6, 11) : 2;
    }
    const eL = st.cx - st.w / 2, eR = st.cx + st.w / 2;
    st.eL = eL; st.eR = eR;
    const [cl0, cl1] = T.laneStep(eL + 1.6, eR - 1.6, spd);
    if (ev !== 'gap') T.floor(row, eL, eR);

    const H = caveShell(T, row, eL, eR, prevL, prevR, stepped);
    T.hazards(row, ev, eL, eR, cl0, cl1, d, stepped, {
      gapP: 0.025 + 0.03 * d, spikeEvP: 0.04 + 0.05 * d,
      colP: 0.4 + 0.45 * d, colMax: 1.5 + 2.5 * d, sizeMin: 1.4, sizeMax: 2.4, hMin: 2.6, hMax: 5.5,
      spikeP: 0.3 + 0.15 * d,
      col: (x, s, size, h) => T.stalagmite(row, x, s, size, h, H),
    });
  },
};

// A flooded gorge: a ledge along the foot of each high wall, with the sea between. It runs in
// stretches, and the safe lane keeps to one ledge, crossing only on a deck:
//   jump   ledges wide, sea narrow: you can jump across
//   wide   ledges thin, sea too wide to jump, but there are platforms on piers down the middle
//   broken the ledge the lane isn't on has fallen in. Only ever follows a `jump`
//   deck   a bridge from wall to wall, where the lane changes sides
const GORGE_INNER = { jump: 2.5, wide: 4.8, broken: 2.8, deck: 0 };   // half the sea's width
const Gorge = {
  name: 'SUNKEN GORGE',
  hue: 0,
  walls: true,
  row(T, row, d, spd) {
    const st = T.st, rs = st.rowInSec, left = SECTION_ROWS - rs;
    const secs = t => Math.ceil(spd * t / ROW);   // rows in t seconds
    if (rs === 0) st.gorge = { mode: 'deck', n: 0, min: 8, side: st.lane >= st.cx ? 1 : -1, next: 'jump', plat: 0 };
    const g = st.gorge;
    st.w += clamp(16 - st.w, -0.5, 0.5);
    const cx = st.cx, eL = cx - st.w / 2, eR = cx + st.w / 2;
    st.eL = eL; st.eR = eR;
    const ev = T.eventTick();

    // Which stretch? A new one starts only once the lane fits it, so the lane is never cut off.
    const range = m => [Math.min(GORGE_INNER[m] + 1.1, 6), st.w / 2 - 1.6];
    const ending = left <= 26;                     // finish on a deck, whichever side you're on
    if (ending) g.next = 'deck';
    else if (!g.next && g.n >= g.min) {
      g.next = g.mode !== 'jump' ? 'jump' : T.chance(0.4) ? 'wide' : T.chance(0.5) ? 'broken' : 'deck';
    }
    if (g.next && g.mode !== g.next && !ev && !st.ev && (ending || g.n >= g.min)) {
      const [a, b] = range(g.next), off = (st.lane - cx) * g.side;
      if (g.next === 'deck' || (off >= a - 0.01 && off <= b + 0.01)) {
        g.mode = g.next; g.next = null; g.n = 0; g.plat = 0;
        if (g.mode === 'deck' && !ending) g.side = -g.side;
        g.min = { jump: secs(2.2), wide: secs(2.5), broken: secs(1.5), deck: secs(0.6) }[g.mode];
      }
    }
    g.n++;
    let [lo, hi] = range(g.mode === 'deck' ? 'jump' : g.mode);
    // (from anywhere else the lane already fits a `jump`, and mustn't leave its thin ledge early)
    if (g.mode === 'jump' && g.next && g.next !== 'deck') [lo, hi] = range(g.next);
    if (g.mode === 'jump' && g.next === 'deck') hi = lo + 0.5;
    const [cl0, cl1] = T.laneToward(cx + (g.side > 0 ? lo : -hi), cx + (g.side > 0 ? hi : -lo), spd, g.mode === 'deck' ? 0.65 : 0.5);

    const inner = GORGE_INNER[g.mode];
    let strips = [[eL, cx - inner], [cx + inner, eR]];
    if (g.mode === 'deck') strips = [[eL, eR]];
    if (g.mode === 'broken') strips = [strips[g.side > 0 ? 1 : 0]];
    if (ev !== 'gap') {
      if (g.mode === 'deck') {
        // solid ledges with a thin span between them, on piers
        T.floor(row, eL, eR, -0.7);
        T.sand(row, eL, cx - 4.5, FLOOR_Y0, -0.7, row.s0, row.s1, grayHex(0.06), false);
        T.sand(row, cx + 4.5, eR, FLOOR_Y0, -0.7, row.s0, row.s1, grayHex(0.06), false);
        if (g.n % 4 === 2) T.sand(row, cx - 0.8, cx + 0.8, FLOOR_Y0, -0.7, row.s0 + 1, row.s0 + 3, grayHex(0.1), false);
      } else for (const [a, b] of strips) T.floor(row, a, b);
    }

    if (g.mode === 'wide' && ev !== 'gap') {
      const on = secs(0.45), off = secs(0.2), k = g.plat++ % (on + off);
      if (k >= off) {
        T.floor(row, cx - 1.7, cx + 1.7, -0.7);
        const pier = T.sand(row, cx - 0.6, cx + 0.6, FLOOR_Y0, -0.7, row.s0 + 1, row.s0 + 3, grayHex(0.12), false);
        T.lineS(row, cx - 0.62, pier.s0, pier.s1, C.magenta, -5);
        if (k === off + 1 && T.chance(0.2)) T.crystal(row, cx, 0.9, row.s0 + 2, 'gold');
      }
    }
    // an obelisk standing in the sea between the ledges
    if (g.mode === 'jump' && !ev && !st.ev && g.n > 3 && T.chance(0.1)) {
      T.column(row, cx + T.r(-0.6, 0.6), row.s0 + 2, T.r(1.3, 1.9), T.r(5, 10), FLOOR_Y0);
      T.sand(row, cx - 0.9, cx + 0.9, FLOOR_Y0, FLOOR_Y0 + 1, row.s0 + 1, row.s0 + 3, grayHex(0.05), false);   // its footing, where the drop is deeper
    }

    // High walls: one block a row at the bottom, then bigger, coarser ones above and behind.
    for (const side of [-1, 1]) {
      const edge = side < 0 ? eL : eR;
      const span = (a, b) => (side < 0 ? [edge - b, edge - a] : [edge + a, edge + b]);
      const nz = Math.sin(row.i * 0.31 + st.phase + side) * 0.5 + 0.5;
      const h = 9 + 5 * nz + T.r(0, 2);
      T.sand(row, ...span(0, 4), FLOOR_Y0, h, row.s0, row.s1, grayHex(T.r(0.12, 0.2)));
      T.lineS(row, edge - side * 0.04, row.s0, row.s1, C.purple, h);
      T.highWall(row, edge, side, 3.5, 24, 40);
    }

    const calm = g.mode === 'deck' && !ending, noEv = calm || ending || g.next;
    T.hazards(row, ev, eL, eR, cl0, cl1, d, false, {
      strips,
      gapP: noEv ? 0 : 0.04 + 0.04 * d, spikeEvP: noEv ? 0 : 0.03 + 0.04 * d,
      colP: calm || g.mode === 'wide' ? 0 : 0.25 + 0.35 * d, colMax: 1 + 1.5 * d, sizeMin: 1, sizeMax: 1.6, hMin: 4, hMax: 8,
      spikeP: calm ? 0 : 0.15 + 0.1 * d,
    });
  },
};

// A cave with the sea let in. The floor is a shore that keeps changing sides: water on the left,
// the right, down the middle, or both sides of a spit. x is from the middle; +-SHORE is the wall.
// The safe lane only ever walks: the next stretch starts once the lane stands on rock that's in
// both. Other ways over are jumps (the middle channel is 5 m, the stepping stones 3 m off).
const SHORE = 9;
const GROTTO = {
  full: [[-SHORE, SHORE]],
  left: [[-1.6, SHORE]],
  right: [[-SHORE, 1.6]],
  middle: [[-SHORE, -2.5], [2.5, SHORE]],
  spit: [[-3.6, 3.6]],
};
const Grotto = {
  name: 'CYBER GROTTO',
  hue: 0,
  walls: true,
  cave: true,
  flooded: true,   // the sea stands higher in here, and lights the rock
  row(T, row, d, spd) {
    const st = T.st, rs = st.rowInSec, left = SECTION_ROWS - rs;
    const secs = t => Math.ceil(spd * t / ROW);
    st.w = SHORE * 2;
    const cx = st.cx, eL = cx - SHORE, eR = cx + SHORE;
    st.eL = eL; st.eR = eR;
    if (rs === 0) st.grotto = { mode: 'full', n: 0, min: 10, next: null, stone: 0 };
    const g = st.grotto, ev = T.eventTick();
    const off = () => st.lane - cx;
    const under = m => GROTTO[m].find(f => off() >= f[0] && off() <= f[1]) || GROTTO[m][0];
    // the part of the lane's own piece of floor that carries on into stretch m, less a margin
    const shared = m => {
      const f = under(g.mode);
      return GROTTO[m].map(n => [Math.max(f[0], n[0]) + 1.1, Math.min(f[1], n[1]) - 1.1])
        .reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    };

    const ending = left <= 26;    // finish on a full floor
    if (ending) g.next = g.mode === 'full' ? null : 'full';
    else if (!g.next && g.n >= g.min) {
      const can = Object.keys(GROTTO).filter(m => m !== g.mode && m !== 'full' && shared(m)[1] - shared(m)[0] > 0.5);
      g.next = can[T.ri(0, can.length - 1)];
    }
    if (g.next && !ev && !st.ev) {
      const [a, b] = shared(g.next);
      if (off() >= a - 0.01 && off() <= b + 0.01) { g.mode = g.next; g.next = null; g.n = 0; g.stone = 0; g.min = secs(T.r(2, 3.2)); }
    }
    g.n++;
    const f = under(g.mode);
    const [lo, hi] = g.next ? shared(g.next) : [Math.max(f[0] + 1.1, 1.6 - SHORE), Math.min(f[1] - 1.1, SHORE - 1.6)];
    const [cl0, cl1] = T.laneToward(cx + lo, cx + hi, spd, 0.5);

    const strips = GROTTO[g.mode].map(p => [cx + p[0], cx + p[1]]);
    const seaL = g.mode === 'left' || g.mode === 'spit', seaR = g.mode === 'right' || g.mode === 'spit';
    if (ev !== 'gap') {
      for (const [a, b] of strips) T.floor(row, a, b);
      // stepping stones across the open water
      if (g.mode === 'left' || g.mode === 'right') {
        const gap = secs(0.45), k = g.stone++ % (gap + secs(0.45)), x = cx + (seaL ? -1 : 1) * 5.9;
        if (k >= gap) {
          T.floor(row, x - 1.3, x + 1.3);
          if (k === gap + 1 && T.chance(0.12)) T.crystal(row, x, 0.9, row.s0 + 2, 'gold');
        }
      }
    }
    const H = caveShell(T, row, eL, eR, eL, eR, false, seaL, seaR);
    // rocks standing in the water, always lower than the floor
    if (g.mode !== 'full' && T.chance(0.4)) {
      const x = g.mode === 'middle' ? 0 : (seaL && (!seaR || T.chance(0.5)) ? -1 : 1) * T.r(5, 8);
      if (g.mode === 'middle' || g.mode === 'spit') T.cone(row, cx + x + T.r(-0.8, 0.8), row.s0 + T.r(0.5, 3.5), -7, T.r(4, 6.5), T.r(1.4, 2.6), T.chance(0.5) ? C.cyan : null);
    }

    const noEv = ending || g.next;
    T.hazards(row, ev, eL, eR, cl0, cl1, d, false, {
      strips,
      gapP: noEv ? 0 : 0.03 + 0.03 * d, spikeEvP: noEv ? 0 : 0.03 + 0.04 * d,
      colP: 0.3 + 0.4 * d, colMax: 1.3 + 1.7 * d, sizeMin: 1.3, sizeMax: 2.1, hMin: 2.6, hMax: 5.5,
      spikeP: 0.2 + 0.12 * d,
      col: (x, s, size, h) => T.stalagmite(row, x, s, size, h, H),
    });
  },
};

// The order they come in. The two caves follow open zones, where you can see the cliff coming.
export const GENS = [Canyon, Causeway, Cave, Gorge, Pillars, Grotto];

export function sectorOf(dist) {
  const idx = Math.floor(Math.max(0, dist) / SECTION_LEN);
  return { idx, gen: GENS[idx % GENS.length] };
}

// The whole world's hue shift, in degrees, for a sector. The first time through the styles is
// the original look; each cycle after that turns every colour round the wheel. Add a style to
// GENS and the cycles get longer by themselves.
export const CYCLE_HUES = [0, 100, 220, 50, 290, 150, 330, 190];
export function hueOf(idx) {
  return (CYCLE_HUES[Math.floor(idx / GENS.length) % CYCLE_HUES.length] + GENS[idx % GENS.length].hue) % 360;
}

// ---------------------------------------------------------------------------

export class Track {
  // lookOf: what the cave in a sector is made of (it only changes how it's drawn)
  constructor(seed, lookOf = () => 'rock') {
    this.lookOf = lookOf;
    this.rng = mulberry32(seed);
    this.rows = new Map();
    this.next = -4;   // a short runway behind the start
    this.version = 0;
    this.caves = [];   // { s0, s1, x0, x1, look }: where each cave starts and ends, for its cliff faces
    this.st = {
      cx: 0, w: 13, eL: -6.5, eR: 6.5,
      lane: 0, laneT: 0, laneTimer: 0,
      cool: 20, stepT: 8, ev: null, fork: null,   // cool 20: a calm warm-up at the very start
      sec: -1, gen: null, rowInSec: 0,
      phase: this.rng() * 100, prevFloor: [],
      gorge: null, grotto: null,
      nextCrystal: 8, crystalN: 0,
    };
  }

  r(a = 0, b = 1) { return a + (b - a) * this.rng(); }
  ri(a, b) { return Math.floor(this.r(a, b + 1)); }
  chance(p) { return this.rng() < p; }

  ensure(upTo) { while (this.next <= upTo) { this.build(this.next++); this.version++; } }
  prune(below) {
    for (const k of this.rows.keys()) if (k < below) { this.rows.delete(k); this.version++; }
  }

  build(i) {
    const st = this.st;
    const dist = i * ROW;
    const d = difficulty(dist), spd = speedAt(dist);
    const sec = Math.max(0, Math.floor(i / SECTION_ROWS));
    if (sec !== st.sec) {
      st.sec = sec;
      st.gen = GENS[sec % GENS.length];
      st.rowInSec = 0;
      st.cool = Math.max(st.cool, 5);
      st.fork = null;
      if (st.gen.cave) this.caves.push({ s0: dist, s1: dist + SECTION_LEN, x0: st.cx, x1: null, flooded: !!st.gen.flooded, look: this.lookOf(sec) });
    }
    const row = {
      i, s0: dist, s1: dist + ROW,
      sand: [], solids: [], hazards: [], neon: [], shapes: [], spikes: [], fires: [], rubble: [], crystals: [], floor: [],
    };
    st.gen.row(this, row, d, spd);
    row.cx = st.cx; row.cave = !!st.gen.cave; row.open = !!st.gen.open; row.sec = sec;
    row.look = row.cave ? this.caves[this.caves.length - 1].look : 'rock';
    if (row.cave && st.rowInSec === SECTION_ROWS - 1) this.caves[this.caves.length - 1].x1 = st.cx;
    row.eL = st.eL; row.eR = st.eR; row.walls = !!st.gen.walls;
    row.lane = st.lane;   // where the guaranteed-safe path is at the end of this row

    // Glowing edges wherever the floor starts or stops: gap lips, drop-offs
    // and the front faces of steps.
    const diff = subtract(st.prevFloor, row.floor).concat(subtract(row.floor, st.prevFloor));
    for (const [a, b] of diff) this.lineX(row, a, b, row.s0, C.orange, 0.04);
    st.prevFloor = row.floor;

    if (!st.ev && st.cool > 0) st.cool--;
    st.rowInSec++;
    this.rows.set(i, row);
  }

  // --- lane --------------------------------------------------------------

  // Moves the guaranteed-safe lane no faster than the player can strafe.
  // Returns the x range the lane sweeps through this row.
  laneStep(lo, hi, spd, tMin = 3, tMax = 8) {
    const st = this.st;
    if (lo > hi) lo = hi = (lo + hi) / 2;
    const max = 0.5 * STRAFE * ROW / spd;
    if (--st.laneTimer <= 0) { st.laneT = this.r(lo, hi); st.laneTimer = this.ri(tMin, tMax); }
    st.laneT = clamp(st.laneT, lo, hi);
    const prev = st.lane;
    st.lane += clamp(st.laneT - st.lane, -max, max);
    st.lane = clamp(st.lane, lo, hi);
    return [Math.min(prev, st.lane), Math.max(prev, st.lane)];
  }

  // Like laneStep, but the lane walks to the range instead of being held inside it. For tracks
  // with more than one path. rate: share of your strafe speed.
  laneToward(lo, hi, spd, rate) {
    const st = this.st, max = rate * STRAFE * ROW / spd, prev = st.lane;
    if (--st.laneTimer <= 0) { st.laneT = this.r(lo, hi); st.laneTimer = this.ri(3, 8); }
    st.laneT = clamp(st.laneT, lo, hi);
    st.lane += clamp(st.laneT - st.lane, -max, max);
    return [Math.min(prev, st.lane), Math.max(prev, st.lane)];
  }

  // --- events: gaps and full-width spike rows, with clear approach rows ---

  eventTick() {
    const ev = this.st.ev;
    if (!ev) return null;
    if (ev.in > 0) { ev.in--; return 'approach'; }
    ev.len--;
    // keep the landing clear: a jump at this speed carries you spd * airtime metres
    if (ev.len <= 0) { this.st.ev = null; this.st.cool = Math.max(this.st.cool, ev.land); }
    return ev.type;
  }
  planEvent(type, len, spd) {
    const air = 2 * JUMP_V / GRAVITY;
    this.st.ev = { type, len, in: 1 + Math.ceil(spd * 0.2 / ROW), land: 2 + Math.ceil(spd * air / ROW) };
  }

  hazards(row, ev, eL, eR, cl0, cl1, d, stepped, o) {
    const st = this.st, rs = st.rowInSec;
    const mid = row.s0 + ROW / 2;
    const strips = o.strips || [[eL, eR]];   // the pieces of floor
    if (ev === 'gap') { this.laneCrystal(row, 1.6); return; }
    if (ev === 'spikes') {
      for (const [a, b] of strips) this.spikes(row, a + 0.1, b - 0.1, mid);
      this.laneCrystal(row, 1.8);
      return;
    }
    if (ev === 'approach') { this.laneCrystal(row); return; }
    if (stepped || st.cool > 0 || rs < 8 || st.ev) { this.laneCrystal(row); return; }

    if (this.chance(o.gapP)) {
      const spd = speedAt(row.s0);
      const len = 1 + (d > 0.3 && this.chance(0.5) ? 1 : 0) + (spd > 28 && this.chance(0.3) ? 1 : 0);
      this.planEvent('gap', len, spd);
      this.laneCrystal(row);
      return;
    }
    if (this.chance(o.spikeEvP)) { this.planEvent('spikes', 1, speedAt(row.s0)); this.laneCrystal(row); return; }

    let placed = false;
    const cols = [];
    if (this.chance(o.colP)) {
      const n = 1 + Math.floor(this.rng() * o.colMax);
      for (let c = 0; c < n; c++) {
        for (let t = 0; t < 6; t++) {
          const size = this.r(o.sizeMin, o.sizeMax), hs = size / 2;
          const [a, b] = strips.length > 1 ? strips[this.ri(0, strips.length - 1)] : strips[0];
          if (b - a < size + 0.4) break;
          const x = this.r(a + hs + 0.2, b - hs - 0.2);
          if (x + hs > cl0 - CLR && x - hs < cl1 + CLR) continue;
          if (cols.some(cx => Math.abs(cx - x) < hs + 1.8)) continue;
          const s = this.r(row.s0 + hs + 0.2, row.s1 - hs - 0.2);
          const h = this.r(o.hMin, o.hMax);
          if (o.col) o.col(x, s, size, h); else this.column(row, x, s, size, h);
          cols.push(x);
          placed = true;
          // Risky crystal tucked beside the column.
          if (this.chance(CRYSTALS.goldByColumn)) {
            const side = x < (eL + eR) / 2 ? -1 : 1;
            const cxp = x + side * (hs + 0.7);
            if (strips.some(f => cxp > f[0] + 0.5 && cxp < f[1] - 0.5)) this.crystal(row, cxp, 0.9, s, 'gold');
          }
          break;
        }
      }
    }
    if (!placed && this.chance(o.spikeP)) {
      // on the lane's own piece of floor, beside the lane
      const [fL, fR] = strips.find(f => cl0 >= f[0] && cl1 <= f[1]) || [cl0, cl1];
      const lw = (cl0 - CLR) - fL, rw = fR - (cl1 + CLR);
      const s = row.s0 + ROW / 2 + this.r(-1, 1);
      const useLeft = lw >= 1.2 && (rw < 1.2 || this.chance(0.5));
      if (useLeft) { this.spikes(row, fL + 0.1, cl0 - CLR, s); placed = true; }
      else if (rw >= 1.2) { this.spikes(row, cl1 + CLR, fR - 0.1, s); placed = true; }
    }
    this.laneCrystal(row);   // the lane is clear of columns and spikes, so one always fits
  }

  laneCrystal(row, y = 0.9) {
    const st = this.st;
    if (row.i < st.nextCrystal) return;
    const boost = ++st.crystalN % CRYSTALS.boostEvery === 0;
    this.crystal(row, st.lane, y, row.s0 + ROW / 2, boost ? 'boost' : 'cyan');
    st.nextCrystal = row.i + this.ri(CRYSTALS.gapMin, CRYSTALS.gapMax);
  }

  // --- primitives ----------------------------------------------------------

  sand(row, x0, x1, y0, y1, s0, s1, c, solid = true) {
    const b = { x0, x1, y0, y1, s0, s1, c };
    row.sand.push(b);
    if (solid) row.solids.push(b);
    return b;
  }
  neon(row, x0, x1, y0, y1, s0, s1, c) { row.neon.push({ x0, x1, y0, y1, s0, s1, c }); }
  lineX(row, x0, x1, s, c, y = 0.03) { this.neon(row, x0, x1, y - 0.03, y + 0.03, s - 0.04, s + 0.04, c); }
  lineS(row, x, s0, s1, c, y = 0.03) { this.neon(row, x - 0.04, x + 0.04, y - 0.03, y + 0.03, s0, s1, c); }

  floor(row, x0, x1, y0 = FLOOR_Y0) {
    this.sand(row, x0, x1, y0, 0, row.s0, row.s1, grayHex(this.r(0.045, 0.06)));
    row.floor.push([x0, x1]);
    this.lineS(row, x0 + 0.04, row.s0, row.s1, C.cyanDim);
    this.lineS(row, x1 - 0.04, row.s0, row.s1, C.cyanDim);
  }

  // A coarse layer of high wall behind the near ones: one big block a side every two rows, so
  // depth costs almost nothing. (Two rows at most: rows are dropped soon after you pass them.)
  highWall(row, edge, side, back, hMin, hMax) {
    if (row.i % 2) return;
    const n = Math.sin(row.i * 0.13 + this.st.phase * 2 + side * 2.3) * 0.5 + 0.5;
    const h = Math.max(1, hMin + (hMax - hMin) * (n * 0.7 + this.r(0, 0.3)));
    const a = back + this.r(0, 2), b = back + 15;
    this.sand(row, side < 0 ? edge - b : edge + a, side < 0 ? edge - a : edge + b, FLOOR_Y0, h, row.s0, row.s0 + ROW * 2, grayHex(this.r(0.07, 0.13)), false);
    this.lineS(row, edge + side * a, row.s0, row.s0 + ROW * 2, C.purple, h);
  }

  // Shapes: obelisks and rough rock cones with neon edges, drawn from (x, s) with their base at y.
  // A negative height hangs down. n: neon colour.
  shape(row, kind, x, s, y, h, w, n, extra) {
    const o = { kind, x, s, y, h, w, n, c: grayHex(this.r(0.03, 0.07)), yaw: 0, lean: 0, ...extra };
    row.shapes.push(o);
    return o;
  }
  // part: what it is to a cave ('foot' of a wall, 'drape' down one, 'lump' or 'tip' on the roof), for
  // caves that aren't made of rock. Without one, it's an obstacle or stands in the sea.
  cone(row, x, s, y, h, w, n, extra) { return this.shape(row, 'cone', x, s, y, h, w, n, { yaw: this.r(0, 6.28), c: grayHex(this.r(0.09, 0.16)), ...extra }); }

  // The box you hit. Its `column` is the shapes to clear away when a boost smashes it.
  obstacle(row, x, s, size, y0, y1, shapes) {
    const hs = size / 2;
    row.solids.push({ x0: x - hs, x1: x + hs, y0, y1, s0: s - hs, s1: s + hs, column: shapes });
  }

  column(row, x, s, size, h, y0 = -0.5) {
    this.obstacle(row, x, s, size, y0, h, [this.shape(row, 'obelisk', x, s, y0, h - y0, size, C.magenta)]);
  }

  // A rock spike growing from the cave floor, sometimes meeting one hanging from the roof.
  stalagmite(row, x, s, size, h, roof) {
    const parts = [this.cone(row, x, s, -0.3, h + 0.3, size, C.magenta)];
    const joined = this.chance(0.35);
    if (joined) parts.push(this.cone(row, x, s, roof + 1, -(roof + 1 - h * 0.55), size * 1.3, C.magenta));
    this.obstacle(row, x, s, size * 0.85, -0.5, joined ? roof : h, parts);
  }

  // Boosting through a column takes it out of the track.
  smash(row, b) {
    row.solids = row.solids.filter(o => o !== b);
    row.shapes = row.shapes.filter(o => !b.column.includes(o));
    this.version++;
  }

  spikes(row, x0, x1, s) {
    if (x1 - x0 < 0.6) return;
    const n = Math.max(1, Math.floor((x1 - x0) / 0.85));
    const sp = (x1 - x0) / n;
    for (let k = 0; k < n; k++) {
      row.spikes.push({ x: x0 + sp * (k + 0.5), s: s + this.r(-0.15, 0.15), size: this.r(0.85, 1.15) });
    }
    row.hazards.push(spikeBox(x0, x1, s));
    this.lineX(row, x0, x1, s - 0.55, C.red, 0.03);
    row.neon[row.neon.length - 1].keep = true;   // danger red, whatever the world's hue
  }

  // --- lightning -------------------------------------------------------------

  // Could a bolt land on row i, w wide around x? Returns where its fire would burn, or null.
  // Off the safe lane it can land beside it. On the lane it has to be jumpable, so there must be
  // clear floor for a run-up and a landing, both for this fire and for whatever is before it.
  strikeSpot(i, x, w, spd, cave = false) {
    const row = this.rows.get(i);
    if (!row || row.cave !== cave || row.hazards.length) return null;
    const f = row.floor.find(p => x > p[0] && x < p[1]);
    if (!f) return null;
    const x0 = Math.max(f[0] + 0.1, x - w / 2), x1 = Math.min(f[1] - 0.1, x + w / 2);
    if (x1 - x0 < 1.2) return null;
    const lanes = [-1, 0, 1].map(k => this.rows.get(i + k)?.lane ?? row.lane);
    const hit = (a, b, lo, hi) => b > lo - CLR && a < hi + CLR;
    if (hit(x0, x1, Math.min(...lanes), Math.max(...lanes))) {
      const reach = Math.ceil(spd * 2 * JUMP_V / GRAVITY / ROW) + 2;
      for (let j = i - reach; j <= i + reach; j++) {
        const r = this.rows.get(j);
        if (!r || !r.floor.some(p => r.lane > p[0] && r.lane < p[1])) return null;
        if (r.hazards.some(h => hit(h.x0, h.x1, r.lane, r.lane))) return null;
      }
    }
    return { i, x0, x1, s: row.s0 + ROW / 2 };
  }

  // The bolt has landed, or the roof: a strip of 'fires' or 'rubble', the same size to hit as a
  // strip of spikes. by: how it kills you.
  land({ i, x0, x1, s }, what, by) {
    const row = this.rows.get(i);
    if (!row) return;
    row[what].push({ x0, x1, s });
    row.hazards.push({ ...spikeBox(x0, x1, s), by });
    this.lineX(row, x0, x1, s - 0.55, C.red, 0.03);
    row.neon[row.neon.length - 1].keep = true;
    this.version++;
  }

  clearSpikes(row) {
    if (!row.hazards.length) return;
    row.hazards = []; row.spikes = []; row.fires = []; row.rubble = [];
    row.neon = row.neon.filter(o => !o.keep);   // their red line
    this.version++;
  }

  // kind: 'cyan' (missing one costs vibe), 'gold' (bonus) or 'boost' (fills the boost gauge)
  crystal(row, x, y, s, kind = 'cyan') {
    row.crystals.push({ x, y, s, kind, c: KIND_COLOR[kind], alive: true, missed: false, ph: this.rng() * 6.28 });
  }

  // Decorative black obelisks standing (a little crooked) in the ocean.
  monolith(row, cx, p) {
    if (!this.chance(p)) return;
    const x = cx + (this.chance(0.5) ? 1 : -1) * this.r(14, 70);
    this.shape(row, 'obelisk', x, row.s0 + this.r(0, ROW), -12, this.r(17, 44), this.r(2.5, 6), this.chance(0.5) ? C.magenta : C.cyan,
      { yaw: this.r(-0.5, 0.5), lean: this.r(-0.07, 0.07), sea: true });
  }
}
