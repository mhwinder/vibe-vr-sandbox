// Tiny WebAudio synthwave engine: a looping sequencer, wind, and SFX.

const BPM = 104;
const STEP = 60 / BPM / 4;
// A minor - F - C - G
const PROG = [
  { root: 45, tones: [0, 3, 7] },
  { root: 41, tones: [0, 4, 7] },
  { root: 48, tones: [0, 4, 7] },
  { root: 43, tones: [0, 4, 7] },
];
const ARP = [0, 1, 2, 1, 2, 0, 1, 2, 0, 2, 1, 2, 0, 1, 2, 1];

function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

export class Synth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.drums = false;   // full beat while running
    this.level = 0;       // sector intensity
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(comp);

    this.music = ctx.createGain(); this.music.gain.value = 0.55;
    // the music goes muffled as your vibe runs down
    this.vibeF = ctx.createBiquadFilter(); this.vibeF.type = 'lowpass'; this.vibeF.frequency.value = 18000;
    this.music.connect(this.vibeF); this.vibeF.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.master);

    // Echo bus for arps and pings.
    this.echo = ctx.createDelay(1); this.echo.delayTime.value = STEP * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const echoOut = ctx.createGain(); echoOut.gain.value = 0.5;
    this.echo.connect(fb); fb.connect(this.echo); this.echo.connect(echoOut); echoOut.connect(this.master);

    // Noise buffer shared by drums, wind and impacts.
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Wind: looping noise through a wandering band-pass.
    const wn = ctx.createBufferSource(); wn.buffer = this.noise; wn.loop = true;
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.Q.value = 0.8; this.windF.frequency.value = 500;
    this.windG = ctx.createGain(); this.windG.gain.value = 0.0;
    wn.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master);
    wn.start();

    this.stepIdx = 0;
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.05);
  }

  // Called each frame with current speed so wind howls louder as you go faster.
  setWind(speed, t) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const gust = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1);
    this.windG.gain.setTargetAtTime(0.03 + speed * 0.0035 * (0.6 + gust * 0.6), now, 0.2);
    this.windF.frequency.setTargetAtTime(300 + speed * 18 + gust * 500, now, 0.2);
  }

  // v: 0 (out of vibe) to 1 (full). Clear above 60%, then closing down.
  setVibe(v) {
    if (!this.ctx) return;
    const k = Math.min(1, v / 0.6);
    this.vibeF.frequency.setTargetAtTime(350 * Math.pow(18000 / 350, k), this.ctx.currentTime, 0.15);
  }

  schedule() {
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.stepIdx, this.nextTime);
      this.nextTime += STEP;
      this.stepIdx++;
    }
  }

  playStep(i, t) {
    const bar = Math.floor(i / 16) % PROG.length;
    const st = i % 16;
    const ch = PROG[bar];

    if (st === 0) this.pad(ch, t);
    // Arp is always on; it gets brighter with the sector level.
    const tone = ch.tones[ARP[st]];
    this.blip(mtof(ch.root + 24 + tone + (st >= 8 && this.level > 1 ? 12 : 0)), t, 0.05 + Math.min(0.03, this.level * 0.01));

    if (!this.drums) return;
    if (st % 4 === 0) this.kick(t);
    if (st % 8 === 4) this.snare(t);
    if (st % 2 === 1) this.hat(t, 0.08);
    if (st % 2 === 0) this.bass(mtof(ch.root - 12 + (st % 4 === 2 ? 12 : 0)), t);
  }

  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  osc(type, f, t, dur, dest) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    o.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  noiseSrc(t, dur) {
    const n = this.ctx.createBufferSource(); n.buffer = this.noise;
    n.start(t, Math.random()); n.stop(t + dur + 0.05);
    return n;
  }

  pad(ch, t) {
    const ctx = this.ctx, dur = STEP * 16;
    const g = ctx.createGain(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.music);
    for (const tn of ch.tones) for (const det of [-7, 7]) {
      const o = this.osc('sawtooth', mtof(ch.root + 12 + tn), t, dur, f);
      o.detune.value = det;
    }
  }

  blip(f, t, vol) {
    const ctx = this.ctx;
    const g = ctx.createGain(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200 + this.level * 600;
    this.env(g, t, 0.005, vol, 0.12);
    lp.connect(g); g.connect(this.music); g.connect(this.echo);
    this.osc('square', f, t, 0.14, lp);
  }

  bass(f, t) {
    const ctx = this.ctx;
    const g = ctx.createGain(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(200, t + 0.2);
    this.env(g, t, 0.005, 0.22, 0.22);
    lp.connect(g); g.connect(this.music);
    this.osc('sawtooth', f, t, 0.25, lp);
  }

  kick(t) {
    const ctx = this.ctx;
    const g = ctx.createGain(); this.env(g, t, 0.002, 0.9, 0.32);
    g.connect(this.music);
    const o = this.osc('sine', 150, t, 0.35, g);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  }

  snare(t) {
    const ctx = this.ctx;
    const g = ctx.createGain(); this.env(g, t, 0.002, 0.3, 0.18);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    hp.connect(g); g.connect(this.music); g.connect(this.echo);
    this.noiseSrc(t, 0.2).connect(hp);
    const g2 = ctx.createGain(); this.env(g2, t, 0.002, 0.2, 0.08); g2.connect(this.music);
    this.osc('triangle', 190, t, 0.1, g2);
  }

  hat(t, vol) {
    const ctx = this.ctx;
    const g = ctx.createGain(); this.env(g, t, 0.001, vol, 0.04);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
    hp.connect(g); g.connect(this.music);
    this.noiseSrc(t, 0.06).connect(hp);
  }

  // --- SFX -----------------------------------------------------------------

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  jump() {
    if (!this.ctx) return;
    const t = this.now(), g = this.ctx.createGain(); this.env(g, t, 0.005, 0.25, 0.2); g.connect(this.sfx);
    const o = this.osc('triangle', 220, t, 0.22, g); o.frequency.exponentialRampToValueAtTime(700, t + 0.16);
  }

  crystal(combo, gold) {
    if (!this.ctx) return;
    const t = this.now();
    const base = (gold ? 76 : 81) + (combo % 8);
    for (const [m, d] of [[0, 0], [7, 0.05], [12, 0.1]]) {
      const g = this.ctx.createGain(); this.env(g, t + d, 0.003, gold ? 0.22 : 0.16, 0.25);
      g.connect(this.sfx); g.connect(this.echo);
      this.osc('sine', mtof(base + m), t + d, 0.3, g);
    }
  }

  // near: 1 on the track ahead, less for far-off rumbles
  thunder(near) {
    if (!this.ctx) return;
    const t = this.now() + (1 - near) * 0.5, dur = 1.1 + (1 - near) * 0.8;
    const g = this.ctx.createGain(); this.env(g, t, 0.01 + (1 - near) * 0.15, 0.25 + near * 0.55, dur);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300 + near * 5000, t); lp.frequency.exponentialRampToValueAtTime(90, t + dur);
    lp.connect(g); g.connect(this.sfx);
    this.noiseSrc(t, Math.min(1.9, dur)).connect(lp);
  }

  // the crackle building before a bolt
  charge(secs) {
    if (!this.ctx) return;
    const t = this.now(), g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + secs); g.gain.setValueAtTime(0.0001, t + secs + 0.01);
    g.connect(this.sfx);
    const o = this.osc('sawtooth', 180, t, secs, g); o.frequency.exponentialRampToValueAtTime(1500, t + secs);
  }

  // rock coming down: a thud, and stones settling. near as for thunder
  rumble(near) {
    if (!this.ctx) return;
    const t = this.now() + (1 - near) * 0.3, dur = 0.7 + (1 - near) * 1.1;
    const g = this.ctx.createGain(); this.env(g, t, 0.01 + (1 - near) * 0.3, 0.2 + near * 0.6, dur);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160 + near * 900, t); lp.frequency.exponentialRampToValueAtTime(70, t + dur);
    lp.connect(g); g.connect(this.sfx);
    this.noiseSrc(t, Math.min(1.9, dur)).connect(lp);
    if (near < 1) return;
    const b = this.ctx.createGain(); this.env(b, t, 0.004, 0.7, 0.35); b.connect(this.sfx);
    const o = this.osc('sine', 85, t, 0.4, b); o.frequency.exponentialRampToValueAtTime(32, t + 0.3);
  }

  // the hiss of dust before it
  sift(secs) {
    if (!this.ctx) return;
    const t = this.now(), g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + secs); g.gain.setValueAtTime(0.0001, t + secs + 0.01);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(4200, t); bp.frequency.exponentialRampToValueAtTime(900, t + secs);
    bp.connect(g); g.connect(this.sfx);
    this.noiseSrc(t, Math.min(1.9, secs)).connect(bp);
  }

  // a pulse of light setting off down a dark cave
  sweep() {
    if (!this.ctx) return;
    const t = this.now(), g = this.ctx.createGain(); this.env(g, t, 0.25, 0.16, 1.1); g.connect(this.sfx); g.connect(this.echo);
    const o = this.osc('sine', 110, t, 1.4, g); o.frequency.exponentialRampToValueAtTime(330, t + 1.2);
  }

  // a sour drop when a crystal gets away
  miss() {
    if (!this.ctx) return;
    const t = this.now(), g = this.ctx.createGain(); this.env(g, t, 0.005, 0.3, 0.3); g.connect(this.sfx);
    const o = this.osc('triangle', 330, t, 0.35, g); o.frequency.exponentialRampToValueAtTime(140, t + 0.28);
  }

  // full: how full the boost gauge is, 0 to 1. A rising chime, all of it when it's full.
  boostReady(full) {
    if (!this.ctx) return;
    const t = this.now(), notes = [76, 83, 88];
    notes.slice(0, Math.ceil(notes.length * full)).forEach((m, k) => {
      const g = this.ctx.createGain(); this.env(g, t + k * 0.07, 0.004, 0.2, 0.3);
      g.connect(this.sfx); g.connect(this.echo);
      this.osc('square', mtof(m), t + k * 0.07, 0.35, g);
    });
  }

  boost() {
    if (!this.ctx) return;
    const t = this.now();
    const g = this.ctx.createGain(); this.env(g, t, 0.05, 0.7, 1.4);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(5000, t + 0.6);
    bp.connect(g); g.connect(this.sfx); g.connect(this.echo);
    this.noiseSrc(t, 1.5).connect(bp);
    const g2 = this.ctx.createGain(); this.env(g2, t, 0.02, 0.25, 0.8); g2.connect(this.sfx);
    const o = this.osc('sawtooth', 70, t, 0.9, g2); o.frequency.exponentialRampToValueAtTime(420, t + 0.6);
  }

  powerDown() {
    if (!this.ctx) return;
    const t = this.now(), g = this.ctx.createGain(); this.env(g, t, 0.01, 0.45, 1.3); g.connect(this.sfx); g.connect(this.echo);
    const o = this.osc('sawtooth', 300, t, 1.4, g); o.frequency.exponentialRampToValueAtTime(32, t + 1.2);
  }

  bump(strength) {
    if (!this.ctx) return;
    const t = this.now(), v = Math.min(1, 0.3 + strength * 0.08);
    const g = this.ctx.createGain(); this.env(g, t, 0.002, 0.5 * v, 0.15);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    lp.connect(g); g.connect(this.sfx);
    this.noiseSrc(t, 0.2).connect(lp);
    const g2 = this.ctx.createGain(); this.env(g2, t, 0.002, 0.5 * v, 0.12); g2.connect(this.sfx);
    const o = this.osc('sine', 110, t, 0.15, g2); o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
  }

  crash() {
    if (!this.ctx) return;
    const t = this.now();
    const g = this.ctx.createGain(); this.env(g, t, 0.003, 0.9, 1.3);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4000, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    lp.connect(g); g.connect(this.sfx); g.connect(this.echo);
    this.noiseSrc(t, 1.4).connect(lp);
    const g2 = this.ctx.createGain(); this.env(g2, t, 0.003, 0.4, 0.9); g2.connect(this.sfx);
    const o = this.osc('sawtooth', 140, t, 1, g2); o.frequency.exponentialRampToValueAtTime(30, t + 0.9);
  }

  splash() {
    if (!this.ctx) return;
    const t = this.now();
    const g = this.ctx.createGain(); this.env(g, t, 0.01, 0.6, 1.0);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(2500, t); bp.frequency.exponentialRampToValueAtTime(300, t + 1);
    bp.connect(g); g.connect(this.sfx); g.connect(this.echo);
    this.noiseSrc(t, 1.1).connect(bp);
  }

  sector() {
    if (!this.ctx) return;
    const t = this.now();
    [69, 72, 76, 81].forEach((m, k) => {
      const g = this.ctx.createGain(); this.env(g, t + k * 0.09, 0.005, 0.14, 0.4);
      g.connect(this.sfx); g.connect(this.echo);
      this.osc('sawtooth', mtof(m), t + k * 0.09, 0.45, g);
    });
  }
}
