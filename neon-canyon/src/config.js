// Neon Canyon: build stamp and the feel-tuning numbers in one place.
// Bump BUILD on each change you want to test on the Quest.
// Track generation numbers (speeds, gaps, densities) live at the top of track.js.

export const BUILD = '2026-12-23 · v0.4';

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

// The vibe gauge (0 to 100). Letting a cyan crystal go by costs vibe, and at 0 the run is over.
export const VIBE = {
  miss: 20,           // lost for each cyan crystal missed (gold and boost ones are free to miss)
  cyan: 10,           // gained per crystal
  gold: 25,
  boost: 10,
  low: 40,            // at or below this the gauge flashes
};

// Boost: green crystals fill the gauge; when it's full, fire it. You go faster, smash through
// columns and spikes, and glide over gaps, and missed crystals don't count.
export const BOOST = {
  fill: 3,            // boost crystals to fill the gauge
  time: 4,            // seconds
  speed: 1.5,         // times the normal speed
  clear: 1.1,         // seconds of track its closing shockwave clears of pillars and spikes
  up: 60, down: 25,   // m/s^2 into and out of it
};

export const VR = {
  hop: true,          // physically hop to jump
  hopSpeed: 1.1,      // head rising faster than this (m/s) counts as a hop
  lean: true,         // lean your head left/right to strafe
  leanDead: 0.07,     // metres of lean ignored
  leanFull: 0.25,     // metres of lean for full strafe
  punchRadius: 0.4,   // grab crystals with your hands within this distance
};

export const OCEAN = { y: -6, flooded: -2.3 };   // its level, outside and in the grotto

// Weather. Haze: how far you can see, in seconds at your speed (never less than hazeMin metres).
// Storm: bolts land `ahead` seconds in front of you, after a warning glow of `warn` seconds.
export const SKY = {
  hazeSecs: 3, hazeMin: 80,
  stormAhead: 2.9, stormWarn: 0.75,
  stormEvery: [1.1, 2.4],   // seconds between bolts on the track
  stormFar: [0.7, 2.2],     // and between harmless ones in the distance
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
