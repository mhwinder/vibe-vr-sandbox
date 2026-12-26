// What's different this time round: the surroundings off the track, what the caves are made of, and
// the weather.
//
// The first trip round the zones is always plain (open sea, bare rock, clear sky). After that,
// surroundings are drawn per region, and caves and weather per sector. A region is the run of zones
// between two caves: the caves are airlocks, so the outside only ever changes while you're in one.
import { GENS, SECTION_LEN, mulberry32 } from './track.js';

export const SURROUNDINGS = {
  sea: { name: '', lost: 'LOST TO THE OCEAN' },
  spikes: { name: 'SPIKE DROP', lost: 'LOST TO THE SPIKES' },
  forest: { name: 'CYBER FOREST', lost: 'LOST IN THE FOREST' },
  reef: { name: 'UNDERSEA', lost: 'LOST TO THE DEEP' },
};
// (how each one looks is in caves.js)
export const CAVES = {
  rock: { name: '', lost: 'LOST TO THE OCEAN' },
  lava: { name: 'MAGMA', lost: 'LOST TO THE LAVA' },
  circuit: { name: 'MOTHERBOARD', lost: 'SHORT CIRCUIT' },
};
export const WEATHER = { clear: { name: '' }, haze: { name: 'HAZE' }, storm: { name: 'STORM' }, blackout: { name: 'BLACKOUT' }, cavein: { name: 'CAVE-IN' } };
// what each kind of weather is under rock
export const IN_CAVE = { clear: 'clear', haze: 'blackout', storm: 'cavein' };

const genOf = idx => GENS[idx % GENS.length];
const CAVE_ZONES = GENS.filter(g => g.cave).length;
const OPEN = GENS.length - CAVE_ZONES;

function shuffled(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// how many sectors before idx pass the test
function countBefore(idx, test) {
  const per = GENS.filter(test).length;
  let n = Math.floor(idx / GENS.length) * per;
  for (let i = 0; i < idx % GENS.length; i++) if (test(GENS[i])) n++;
  return n;
}

export class Variety {
  // force: { surroundings, cave, weather } to hold one everywhere (from the start card or the URL)
  constructor(seed, force = {}) {
    this.rng = mulberry32(seed ^ 0x5eed);
    this.force = force;
    this.regions = Array(CAVE_ZONES).fill('sea');
    this.caveRng = mulberry32(seed ^ 0xcafe);
    this.looks = [...Array(CAVE_ZONES).fill('rock'), ...shuffled(['lava', 'circuit'], this.caveRng)];   // the second trip has one of each
    this.skies = Array(OPEN).fill('clear');
    this.roofRng = mulberry32(seed ^ 0xd057);
    this.roofs = [...Array(CAVE_ZONES).fill('clear'), ...shuffled(['blackout', 'cavein'], this.roofRng)];
  }

  // Drawn from shuffled bags, so everything turns up, and never the same surroundings twice running.
  region(n) {
    if (this.force.surroundings) return this.force.surroundings;
    while (this.regions.length <= n) {
      const bag = shuffled(Object.keys(SURROUNDINGS), this.rng);
      if (bag[0] === this.regions[this.regions.length - 1]) bag.push(bag.shift());
      this.regions.push(...bag);
    }
    return this.regions[n];
  }

  // What the cave in this sector is made of.
  cave(idx) {
    if (!genOf(idx).cave) return 'rock';
    if (this.force.cave) return this.force.cave;
    const n = countBefore(idx, g => g.cave);
    while (this.looks.length <= n) {
      const bag = shuffled(Object.keys(CAVES), this.caveRng);
      if (bag[0] === this.looks[this.looks.length - 1]) bag.push(bag.shift());
      this.looks.push(...bag);
    }
    return this.looks[n];
  }

  weather(idx) {
    if (genOf(idx).cave) {
      if (this.force.weather) return IN_CAVE[this.force.weather];
      const n = countBefore(idx, g => g.cave);
      while (this.roofs.length <= n) this.roofs.push(...shuffled(['blackout', 'cavein', 'clear', this.roofRng() < 0.5 ? 'blackout' : 'cavein'], this.roofRng));
      return this.roofs[n];
    }
    if (this.force.weather) return this.force.weather;
    const n = countBefore(idx, g => !g.cave);
    while (this.skies.length <= n) this.skies.push(...shuffled(['storm', 'haze', 'clear', this.rng() < 0.5 ? 'storm' : 'haze'], this.rng));
    return this.skies[n];
  }

  // The surroundings at a distance. kind: what's below the track. air: what the light and fog
  // are like. sea: the cave you're in has a sea of its own (the grotto's, or lava), whatever is
  // outside. The next surroundings are up well before you can see out of the far end.
  at(s) {
    const idx = Math.max(0, Math.floor(s / SECTION_LEN)), into = s - idx * SECTION_LEN, gen = genOf(idx);
    const n = countBefore(idx, g => g.cave), here = this.region(n);
    if (!gen.cave) return { kind: here, air: here, sea: false };
    const next = this.region(n + 1);
    if (!gen.flooded && this.cave(idx) === 'rock') { const k = into < 400 ? here : next; return { kind: k, air: k, sea: false }; }
    const k = into < 4 ? here : into > 700 ? next : 'sea';
    return { kind: k, air: k, sea: into >= 4 && into < SECTION_LEN - 4 };
  }

  // "GLASS CAUSEWAY · CYBER FOREST · STORM"
  title(idx) {
    const gen = genOf(idx), out = [gen.name];
    if (gen.cave) out.push(CAVES[this.cave(idx)].name);
    else out.push(SURROUNDINGS[this.at((idx + 0.5) * SECTION_LEN).kind].name);
    out.push(WEATHER[this.weather(idx)].name);
    return out.filter(Boolean).join(' · ');
  }
}
