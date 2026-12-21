// Neon Canyon: build stamp and the feel-tuning numbers in one place.
// Bump BUILD on each change you want to test on the Quest.
// Track generation numbers (speeds, gaps, densities) live at the top of track.js.

export const BUILD = '2026-12-21 · v0.1';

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
  deathY: -5.2,       // fell this far: you're in the cyber ocean
};

export const VR = {
  hop: true,          // physically hop to jump
  hopSpeed: 1.1,      // head rising faster than this (m/s) counts as a hop
  lean: true,         // lean your head left/right to strafe
  leanDead: 0.07,     // metres of lean ignored
  leanFull: 0.25,     // metres of lean for full strafe
  punchRadius: 0.4,   // grab crystals with your hands within this distance
};

export const VIEW = {
  aheadRows: 60,      // rows of track built ahead (4 m each)
  behindRows: 3,
  fogNear: 45,
  fogFar: 230,
  rebase: 400,        // shift the world origin back every this many metres (keeps floats precise)
};
