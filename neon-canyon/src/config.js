// Neon Canyon: build stamp and the feel-tuning numbers in one place.
// Bump BUILD on each change you want to test on the Quest.
// Track generation numbers (speeds, gaps, densities) live at the top of track.js.

export const BUILD = '2026-12-26 · v0.6';

export const PLAYER = {
  halfWidth: 0.42,    // collision box, metres
  height: 1.1,
  halfDepth: 0.6,
  glance: 0.38,       // hit a wall face by less than this and you're nudged aside, not killed
  mantle: 0.45,       // clip a ledge by less than this and you pop up onto it
  steerResponse: 14,  // how fast strafing reaches full speed (1/s)
  coyote: 0.12,       // seconds after leaving the floor you can still jump
  jumpBuffer: 0.15,   // seconds a jump press is remembered before landing
  bumpSlow: 0.9,      // speed multiplier on a hard side bump
  recover: 5,         // m/s^2 to get back up to speed after a bump
  deathDrop: 0.8,     // this far above the cyber ocean's mean level, you're in it
};

// The vibe gauge (0 to 100). It drains all the time, letting a cyan crystal go by costs more, and
// at 0 the run is over. Nothing drains it during a boost.
export const VIBE = {
  drain: [1, 2],      // lost per second, at the starting speed and at top speed (crystals come faster there too)
  miss: 20,           // lost for each cyan crystal missed (gold and boost ones are free to miss)
  cyan: 10,           // gained per crystal
  gold: 25,
  boost: 10,
  low: 40,            // at or below this the gauge flashes
};

// Boost: green crystals fill the gauge, and you can fire it with one or more in it. It uses them
// all. You go faster, smash through columns and spikes, and glide over gaps, and your vibe is safe.
// The lists are for 1, 2 and 3 crystals (the gauge holds as many as `time` has numbers). Small
// boosts also end quicker: you're shielded while you slow down, and with the same ending for all,
// three small boosts protected as much track as a full one.
export const BOOST = {
  time: [1, 2.3, 4],  // seconds
  speed: 1.5,         // times the normal speed
  up: 60,             // m/s^2 into it,
  down: [50, 35, 25], // and out of it
  clear: [0.5, 0.8, 1.1],   // seconds of track its closing shockwave clears of pillars and spikes
};

export const VR = {
  hop: true,          // physically hop to jump
  hopSpeed: 1.1,      // head rising faster than this (m/s) counts as a hop
  lean: true,         // lean your head left/right to strafe
  leanDead: 0.07,     // metres of lean ignored
  leanFull: 0.25,     // metres of lean for full strafe
  punchRadius: 0.4,   // grab crystals with your hands within this distance
  dashDown: 42,       // the dashboard: degrees below eye level,
  dashAway: 0.85,     // metres from your eyes,
  dashWidth: 0.5,     // and metres wide
};

export const OCEAN = { y: -6, flooded: -2.3 };   // its level, outside and in the grotto

// Weather. Haze: how far you can see, in seconds at your speed (never less than hazeMin metres).
// Storm: bolts land `ahead` seconds in front of you, after a warning glow of `warn` seconds.
export const SKY = {
  hazeSecs: 3, hazeMin: 80,
  stormAhead: 2.9, stormWarn: 0.75,
  stormEvery: [1.1, 2.4],   // seconds between bolts on the track
  stormFar: [0.7, 2.2],     // and between harmless ones in the distance
  // the same two under rock: a blackout's seconds of view, and between pulses of light
  darkSecs: 2.5, darkMin: 65, pulseEvery: [3.4, 5.2],
  // and a cave-in: how far ahead the dust starts, its warning, and how often
  caveAhead: 3.2, caveWarn: 1.05, caveEvery: [1.1, 2.4], caveFar: [0.6, 1.8],
};

export const VIEW = {
  aheadRows: 60,      // rows of track drawn ahead (4 m each)
  planRows: 150,      // rows built ahead, so a cave's cliff knows where to stand from far off
  behindRows: 3,
  fogNear: 45,
  fogFar: 230,
  caveFogFar: 170,    // the cave is murkier
  rebase: 400,        // shift the world origin back every this many metres (keeps floats precise)
};
