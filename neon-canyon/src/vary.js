// What's different this time round: the surroundings off the track, and the weather.
//
// The first trip round the zones is always plain (open sea, clear sky). After that, surroundings
// are drawn per region and weather per sector. A region is the run of zones between two caves:
// the caves are airlocks, so the outside only ever changes while you're under rock.
import { GENS, SECTION_LEN, mulberry32 } from './track.js';

export const SURROUNDINGS = {
  sea: { name: '', lost: 'LOST TO THE OCEAN' },
  spikes: { name: 'SPIKE DROP', lost: 'LOST TO THE SPIKES' },
  forest: { name: 'CYBER FOREST', lost: 'LOST IN THE FOREST' },
  reef: { name: 'UNDERSEA', lost: 'LOST TO THE DEEP' },
};
export const WEATHER = { clear: { name: '' }, haze: { name: 'HAZE' }, storm: { name: 'STORM' } };

const genOf = idx => GENS[idx % GENS.length];
const CAVES = GENS.filter(g => g.cave).length;
const OPEN = GENS.length - CAVES;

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
  // force: { surroundings, weather } to hold one everywhere (from the start card or the URL)
  constructor(seed, force = {}) {
    this.rng = mulberry32(seed ^ 0x5eed);
    this.force = force;
    this.regions = Array(CAVES).fill('sea');
    this.skies = Array(OPEN).fill('clear');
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

  weather(idx) {
    if (genOf(idx).cave) return 'clear';
    if (this.force.weather) return this.force.weather;
    const n = countBefore(idx, g => !g.cave);
    while (this.skies.length <= n) this.skies.push(...shuffled(['storm', 'haze', 'clear', this.rng() < 0.5 ? 'storm' : 'haze'], this.rng));
    return this.skies[n];
  }

  // The surroundings at a distance. kind: what's below the track. air: what the light and fog
  // are like, which turns a little sooner, so it's settled before you can see out of the grotto.
  at(s) {
    const idx = Math.max(0, Math.floor(s / SECTION_LEN)), into = s - idx * SECTION_LEN, gen = genOf(idx);
    const n = countBefore(idx, g => g.cave), here = this.region(n);
    if (!gen.cave) return { kind: here, air: here };
    const next = this.region(n + 1);
    if (!gen.flooded) { const k = into < 400 ? here : next; return { kind: k, air: k }; }
    // the grotto has its own sea
    return { kind: into < 4 ? here : into > SECTION_LEN - 60 ? next : 'sea', air: into < 4 ? here : into > 700 ? next : 'sea' };
  }

  // "GLASS CAUSEWAY · CYBER FOREST · STORM"
  title(idx) {
    const gen = genOf(idx), out = [gen.name];
    if (!gen.cave) out.push(SURROUNDINGS[this.at((idx + 0.5) * SECTION_LEN).kind].name, WEATHER[this.weather(idx)].name);
    return out.filter(Boolean).join(' · ');
  }
}
