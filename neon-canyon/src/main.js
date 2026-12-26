// NEON CANYON: bootstrap, physics and the frame loop.
import * as THREE from 'three';
import { BUILD, PLAYER, VIBE, BOOST, OCEAN, SKY, VR, VIEW } from './config.js';
import { Track, ROW, STRAFE, GENS, SECTION_LEN, SPEED, JUMP_V, GRAVITY, speedAt, sectorOf, hueOf, C } from './track.js';
import { TrackView, makeSkyMaterial, makeOceanMaterial, SUN_DIR, FOG_HEX, HUE, FLOOD, TIME, AIR, hueFog } from './world.js';
import { CaveAir, CAVE_LIGHT, DARK } from './caves.js';
import { DUST } from './cavein.js';
import { Variety, SURROUNDINGS, CAVES, WEATHER, IN_CAVE } from './vary.js';
import { SEA_ABOVE, lostBelow } from './surroundings.js';
import { StormView } from './storm.js';
import { Particles, Wind, Flash, Panel, Dash, makeShip, makeGlove } from './fx.js';
import { Input } from './input.js';
import { Synth } from './audio.js';

const params = new URLSearchParams(location.search);
const HW = PLAYER.halfWidth, PH = PLAYER.height, HD = PLAYER.halfDepth;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BEST_KEY = 'neon-canyon-best-v2';   // v2: scores from before the crystals were thinned out don't compare
const DEATHS = { crash: 'HEAD-ON CRASH', spikes: 'SPIKED', fire: 'BURNED', rubble: 'CAVED IN', vibe: 'OUT OF VIBE' };
const FULL = BOOST.time.length;   // boost crystals the gauge holds
const _glow = new THREE.Color(0x0b7f96), _k = new THREE.Color();
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
const mod1 = v => ((v % 1) + 1) % 1;

class Game {
  constructor() {
    const canvas = document.getElementById('c');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shots') });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.setSize(window.innerWidth, window.innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.2;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    r.xr.setFoveation(1);
    if (params.has('fb')) r.xr.setFramebufferScaleFactor(clamp(parseFloat(params.get('fb')) || 1, 0.2, 1.5));

    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(FOG_HEX, VIEW.fogNear, VIEW.fogFar);
    r.setClearColor(FOG_HEX);

    this.rig = new THREE.Group();
    scene.add(this.rig);
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 1500);
    this.rig.add(this.camera);

    // sky, plus a blurred copy of it for reflections on the glitter sand
    const skyMat = makeSkyMaterial(FOG_HEX, true);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), skyMat);
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    scene.add(this.sky);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), makeSkyMaterial(FOG_HEX)));
    const pmrem = new THREE.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(envScene, 0.02, 0.1, 200).texture;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();

    // lights: the low sun ahead backlights everything (silhouettes, glinting sand),
    // a dim violet fill from behind, and a lamp that rides with you
    this.hemi = new THREE.HemisphereLight(0x6a4a8a, 0x08060e, 0.8);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xff7a4a, 1.7);
    this.sun.position.copy(SUN_DIR).multiplyScalar(100);
    this.rig.add(this.sun); this.rig.add(this.sun.target);
    const fill = this.fill = new THREE.DirectionalLight(0x7a6cff, 0.7);
    fill.position.set(10, 20, 40);
    this.rig.add(fill); this.rig.add(fill.target);
    this.lamp = new THREE.PointLight(0xa8ecff, 45, 40, 1.4);
    this.lamp.position.set(0, 3.5, -5);
    this.rig.add(this.lamp);

    // two sheets of sea: the one below you, and the surface overhead when you're under it (coming
    // out of a cave with a sea of its own, you see both)
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(800, 480, 200, 120).rotateX(-Math.PI / 2), makeOceanMaterial(r));
    this.surface = new THREE.Mesh(this.ocean.geometry, makeOceanMaterial(r));
    this.surface.material.uniforms.uTime = this.ocean.material.uniforms.uTime;
    for (const m of [this.ocean, this.surface]) { m.frustumCulled = false; scene.add(m); }
    this.skyMat = skyMat;

    this.view = new TrackView(scene, r);
    this.storm = new StormView(scene);
    this.caveAir = new CaveAir(scene);
    this.fx = new Particles(scene);
    this.wind = new Wind(scene);
    this.flash = new Flash(this.camera);
    this.ship = makeShip();
    this.rig.add(this.ship);
    this.rig.add(this.ship.userData.pool);

    this.input = new Input(r, this.rig);
    this.gloves = [makeGlove(C.cyan), makeGlove(C.magenta)];
    this.audio = new Synth();

    // VR panels: a dashboard close by and low down (see recentre), and a message board ahead
    this.hud = new Dash(VR.dashWidth);
    this.msg = new Panel(1024, 560, 2.2, 1.2);
    this.msg.mesh.position.set(0, 1.7, -3.4);
    this.rig.add(this.hud.mesh); this.rig.add(this.msg.mesh);
    this.hud.mesh.visible = this.msg.mesh.visible = false;

    this.best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
    this.opts = { hop: VR.hop, lean: VR.lean };
    try { Object.assign(this.opts, JSON.parse(localStorage.getItem('neon-canyon-opts') || '{}')); } catch (e) { /* ignore */ }

    // ?sector=N, or the start card's list
    this.startSector = Math.max(0, (parseInt(params.get('sector'), 10) || 1) - 1);
    this.seaY = OCEAN.y;
    this.force = { surroundings: SURROUNDINGS[params.get('around')] ? params.get('around') : '', cave: CAVES[params.get('cave')] ? params.get('cave') : '', weather: Object.keys(IN_CAVE).find(k => [k, IN_CAVE[k]].includes(params.get('weather'))) ?? '' };
    this.time = 0;
    this.last = performance.now();
    this.paused = false;
    this.auto = params.has('auto');
    this.autoBoost = params.get('auto') === 'noboost' ? Infinity : clamp(parseInt(params.get('auto'), 10) || FULL, 1, FULL);
    this.state = 'ready';
    this.head = { prevY: null, vy: 0, baseY: 1.6, zeroX: 0, cd: 0 };
    this.camX = 0;
    this.banner = { text: '', t: 0 };
    this.fps = 0; this.fpsAcc = 0; this.fpsN = 0;
    this.newRun(params.has('seed') ? parseInt(params.get('seed'), 10) : undefined);

    r.compile(scene, this.camera);   // everything, hidden or not, so nothing stutters the first time it's needed

    this.setupDom();
    window.addEventListener('resize', () => this.onResize());
    r.setAnimationLoop(() => this.frame());
  }

  get xr() { return this.renderer.xr.isPresenting; }

  // ── the air: caves, undersea, haze and storms ────────────────────────────────

  // Straight to how it should be here, with no easing (a new run, or a jump in the tests).
  settleAir() {
    const s = this.P.s;
    this.here = this.vary.at(s);
    this.under = this.here.air === 'reef' ? 1 : 0;
    this.wood = this.here.air === 'forest' ? 1 : 0;
    this.haze = this.vary.weather(sectorOf(s).idx) === 'haze' ? 1 : 0;
    this.cloud = this.vary.weather(sectorOf(s).idx) === 'storm' ? 1 : 0;
    this.flashT = 0;
    this.out = this.lightsOut(s) ? 1 : 0;
    this.pulse = null; this.pulseT = 1.5;
  }

  // Has the power gone? You get a second in the light first.
  lightsOut(s) { const { idx } = sectorOf(s); return this.vary.weather(idx) === 'blackout' && s - idx * SECTION_LEN > 45; }

  // k: how deep in a cave you are, 0 to 1. The sky's light goes out and your lamp takes over.
  setAir(dt, k) {
    const s = this.P.s, sec = sectorOf(s).idx;
    this.under = toward(this.under, this.here.air === 'reef' ? 1 : 0, dt / 2.5);
    this.wood = toward(this.wood, this.here.air === 'forest' ? 1 : 0, dt / 2.5);
    this.haze = toward(this.haze, this.vary.weather(sec) === 'haze' ? 1 : 0, dt / 3);
    this.cloud = toward(this.cloud, this.vary.weather(sec) === 'storm' ? 1 : 0, dt / 3);
    this.flashT = Math.max(0, this.flashT - dt * 3.5);
    const off = this.lightsOut(s);
    if (off && this.out === 0 && this.state === 'run') this.audio.powerDown();
    this.out = toward(this.out, off ? 1 : 0, dt / 1.3);
    // the lights sink, come half back, and die
    const o = this.out, dark = k * (o < 0.3 ? o / 0.3 * 0.8 : o < 0.55 ? 0.8 - (o - 0.3) * 1.8 : 0.35 + (o - 0.55) / 0.45 * 0.65);
    const u = this.under, h = this.haze, out = 1 - k;
    const { flooded, look } = this.view.cliff, light = CAVE_LIGHT[look], g = light ? k : 0;
    const f = flooded || look === 'lava' ? k : 0;   // 1 deep in the grotto, or in lava
    const mix = (a, b) => a + (b - a) * k;
    AIR.value.set(h, u, this.flashT * out, this.cloud);
    // in the grotto the sea rises and lights the rock from below; undersea it's over your head
    FLOOD.value = Math.max(f, 0.6 * u) * (1 - 0.5 * dark);
    this.seaY = OCEAN.y + (OCEAN.flooded - OCEAN.y) * f;
    this.hemi.color.setHex(0x6a4a8a).lerp(_k.setHex(light?.sky ?? 0), g);
    this.hemi.groundColor.setHex(0x08060e).lerp(_glow, Math.max(f, u * 0.6)).lerp(_k.setHex(light?.ground ?? 0), g);
    this.hemi.intensity = mix(0.8, 0.9) + (light ? light.hemi * g : 1.6 * f) + 0.9 * u * out + 3.5 * this.flashT * out;
    this.hemi.intensity *= 1 - 0.9 * dark;
    this.sun.intensity = mix(1.7 * (1 - 0.45 * Math.max(h, u)), 0.12) * (1 - 0.7 * dark);
    this.fill.intensity = (mix(0.7, 1.3) + 0.5 * u * out) * (1 - 0.92 * dark);
    this.lamp.intensity = mix(45, 130) * (1 - g + g * (light?.lampK ?? 1)) * (1 - 0.6 * dark);
    this.lamp.color.setHex(0xa8ecff).lerp(_k.setHex(light?.lamp ?? 0), g);
    this.caveFog = { wood: this.wood * 0.75, cave: light, k: g, dark };
    this.lamp.distance = mix(40, 60) * (1 - 0.35 * dark);
    this.scene.environmentIntensity = mix(0.6, 0.4) * (1 - 0.8 * dark);
    // haze: about three seconds of view, whatever your speed
    const see = Math.max(SKY.hazeMin, speedAt(s) * SKY.hazeSecs);
    const near = THREE.MathUtils.lerp(VIEW.fogNear, see * 0.3, h), far = THREE.MathUtils.lerp(VIEW.fogFar, see, h);
    const seeDark = Math.max(SKY.darkMin, speedAt(s) * SKY.darkSecs);
    this.scene.fog.near = mix(near * (1 - 0.45 * u), 20);
    this.scene.fog.far = THREE.MathUtils.lerp(mix(far * (1 - 0.1 * u), VIEW.caveFogFar), seeDark, dark);
    this.applyFogHue();
    this.tickPulse(dt, dark);
  }

  // In a blackout, a pulse of light runs off down the cave every few seconds.
  tickPulse(dt, dark) {
    const P = this.P;
    if (dark > 0.9 && !this.pulse && (this.pulseT -= dt) <= 0) {
      this.pulse = { s: P.s - 4, t: 0 };
      this.pulseT = SKY.pulseEvery[0] + Math.random() * (SKY.pulseEvery[1] - SKY.pulseEvery[0]);
      if (this.state === 'run') this.audio.sweep();
    }
    const p = this.pulse;
    if (p) { p.t += dt; p.s += (P.speed + 85) * dt; if (p.t > 3) this.pulse = null; }
    DARK.value.set(dark, p ? -(p.s - this.origin) : -1e6, p ? Math.min(1, p.t * 4) * Math.min(1, (3 - p.t) / 1.2) : 0);
  }

  // Bolts on the track ahead, and harmless ones off in the distance. In a cave-in it's rock.
  tickStorm(dt) {
    const P = this.P, spd = speedAt(P.s);
    for (const w of this.pending) w.t -= dt;
    const landing = this.pending.filter(w => w.t <= 0);
    this.pending = this.pending.filter(w => w.t > 0);
    for (const w of landing) { if (w.rock) this.rockLands(w); else this.boltLands(w); }
    const weather = this.vary.weather(sectorOf(P.s).idx), rock = weather === 'cavein';
    if (this.state !== 'run' || !(rock || weather === 'storm')) return;
    const every = ([a, b]) => a + Math.random() * (b - a);
    const top = this.view.around.kind === 'reef' ? SEA_ABOVE : 85;
    if ((this.farT -= dt) <= 0 && rock) {
      this.farT = every(SKY.caveFar);
      const s = P.s + 30 + Math.random() * 80, row = this.track.rows.get(Math.floor(s / ROW));
      if (row?.cave) this.view.caveIn.trickle(Math.random() < 0.5 ? row.eL + 0.4 : row.eR - 0.4, s);   // by the walls
      if (Math.random() < 0.5) this.audio.rumble(0.3);
    } else if (this.farT <= 0) {
      this.farT = every(SKY.stormFar);
      const x = P.x + (Math.random() < 0.5 ? -1 : 1) * (45 + Math.random() * 110);
      this.storm.strike(x, this.view.around.kind === 'sea' ? this.seaY : this.view.around.bed, P.s + 90 + Math.random() * 130, top, false);
      this.lightUp(0.35);
      this.audio.thunder(0.3);
    }
    if ((this.boltT -= dt) <= 0 && !this.shield) {
      this.boltT = 0.15;   // no good spot: try again shortly
      const warn = rock ? SKY.caveWarn : SKY.stormWarn, row = Math.floor((P.s + spd * (rock ? SKY.caveAhead : SKY.stormAhead)) / ROW);
      for (let k = 0; k < 4; k++) {
        const r = this.track.rows.get(row + k);
        if (!r || !r.floor.length || r.sec !== this.sector) continue;
        // half of them come for you; the rest land anywhere
        const f = r.floor[Math.floor(Math.random() * r.floor.length)];
        const x = Math.random() < 0.5 ? P.x + (Math.random() - 0.5) * 2 : f[0] + Math.random() * (f[1] - f[0]);
        const spot = this.track.strikeSpot(row + k, x, 1.7 + Math.random() * 1.7, spd, rock);
        // warnings still on their way count as hazards too
        if (!spot || this.pending.some(w => Math.abs(w.i - spot.i) < 12)) continue;
        this.pending.push({ ...spot, t: warn, warn, rock });
        if (rock) this.audio.sift(warn); else this.audio.charge(warn);
        this.boltT = every(rock ? SKY.caveEvery : SKY.stormEvery);
        break;
      }
    }
  }

  boltLands(w) {
    this.track.land(w, 'fires', 'fire');
    const x = (w.x0 + w.x1) / 2, z = -(w.s - this.origin);
    this.storm.strike(x, 0, w.s, this.view.around.kind === 'reef' ? SEA_ABOVE : 85, true);
    this.fx.burst(60, x, 0.2, z, 0xbff4ff, 9, { up: 3, life: 0.8, grav: 14 });
    this.fx.burst(40, x, 0.2, z, C.orange, 6, { up: 2, life: 1, grav: 8 });
    this.lightUp(0.8);
    this.audio.thunder(1);
    this.input.pulse(0.35, 70);
  }

  rockLands(w) {
    this.track.land(w, 'rubble', 'rubble');
    const x = (w.x0 + w.x1) / 2, z = -(w.s - this.origin), dust = DUST[this.view.cliff.look][1];
    this.fx.burst(70, x, 0.3, z, dust, 6, { up: 2.5, life: 1.1, grav: 9 });
    this.audio.rumble(1);
    this.input.pulse(0.4, 110);
  }

  // Flashes are soft and never come faster than about three a second.
  lightUp(a) {
    if (this.time - (this.litAt ?? -1) < 0.34) return;
    this.litAt = this.time;
    this.flashT = Math.max(this.flashT, a);
  }

  // Is it the sea down there (or lava)? A cave can have its own, whatever is outside.
  get overSea() { return this.here.sea || this.here.kind === 'sea'; }
  get inLava() { return this.here.sea && this.view.cliff.look === 'lava'; }

  // The hue to turn the world to in a sector. Some caves hold their own.
  hueFor(idx) { return (CAVE_LIGHT[this.vary.cave(idx)]?.hue ?? hueOf(idx)) / 360; }

  makeTrack() { return new Track(this.seed, idx => this.vary.cave(idx)); }

  why() {
    if (this.deathKind === 'fall' && this.here.sea) return CAVES[this.view.cliff.look].lost;
    if (this.deathKind === 'fall') return SURROUNDINGS[this.here.kind].lost;
    return DEATHS[this.deathKind] || 'GAME OVER';
  }

  // ── runs ────────────────────────────────────────────────────────────────────

  newRun(seed) {
    this.seed = seed ?? ((Math.random() * 1e9) | 0);
    this.vary = new Variety(this.seed, this.force);
    this.track = this.makeTrack();
    this.origin = 0;
    this.P = { s: 1, x: 0, y: 0, vx: 0, vy: 0, speed: 0, grounded: true, coyote: 0, jumpBuf: 0, bumpCd: 0, wallT: 1, airT: 0 };
    this.crystals = 0; this.bonus = 0; this.combo = 0; this.missed = 0;
    this.vibe = 100;
    this.charge = 0;        // boost crystals banked, up to FULL
    this.size = 0;          // the last boost's place in BOOST's lists: crystals used, less one
    this.boostT = 0;        // seconds of boost left
    this.shield = false;    // smashing and gliding: the boost, plus a moment to come down safely
    this.sector = 0;
    this.setHue(this.hueFor(0));
    this.deathKind = '';
    // a practice run starts at another sector (its score doesn't count as a best)
    this.practice = this.startSector > 0 || Object.values(this.force).some(Boolean);
    if (this.startSector > 0) {
      this.sector = this.startSector;
      this.P.s = this.sector * SECTION_LEN + 1;
      this.origin = Math.floor(this.P.s / VIEW.rebase) * VIEW.rebase;
      this.setHue(this.hueFor(this.sector));
    }
    const pr = Math.floor(this.P.s / ROW);
    this.track.ensure(pr + VIEW.planRows);
    this.track.prune(pr - VIEW.behindRows);
    if (this.startSector > 0) this.P.x = this.track.rows.get(pr).lane;
    this.pending = [];      // lightning, or rock, on its way to the track
    this.view.caveIn.clear();
    this.boltT = 2; this.farT = 1;
    this.settleAir();
    this.ship.visible = true;
  }

  start() {
    this.audio.init();
    if (this.state === 'run') return;
    if (this.state !== 'ready') this.newRun();
    this.state = 'run';
    this.P.speed = speedAt(this.P.s) * 0.7;
    this.audio.drums = true; this.audio.level = this.sector;
    this.recentre();
    this.showBanner(`SECTOR ${this.sector + 1} · ${this.vary.title(this.sector)}`);
    this.setOverMsg(null);
  }

  // Where you're standing now is the middle: for leaning, and for the dashboard, which is close
  // enough that it has to be set from your own height and spot.
  recentre() {
    const p = this.camera.position, a = VR.dashDown * Math.PI / 180;
    this.head.zeroX = p.x;
    this.hud.mesh.position.set(p.x, p.y - VR.dashAway * Math.sin(a), p.z - VR.dashAway * Math.cos(a));
    this.hud.mesh.rotation.x = -a;
  }

  // Turns the whole world's colours. hueT is where it's heading; tickHue eases it there.
  setHue(turns) {
    this.hueT = turns;
    HUE.value = turns;
    this.applyFogHue();
  }

  tickHue(dt) {
    let d = mod1(this.hueT - HUE.value);
    if (d > 0.5) d -= 1;    // the short way round
    if (d === 0) return;
    const step = dt / 6;    // a third of the wheel takes 2 seconds
    HUE.value = Math.abs(d) <= step ? this.hueT : mod1(HUE.value + Math.sign(d) * step);
    this.applyFogHue();
  }

  applyFogHue() {
    hueFog(this.scene.fog.color, HUE.value, this.caveFog || { wood: 0 });
    this.renderer.setClearColor(this.scene.fog.color);
  }

  score() { return Math.floor(this.P.s) + this.bonus; }

  die(kind) {
    if (this.state !== 'run') return;
    this.state = 'dying'; this.dyingT = 0; this.deathKind = kind;
    this.audio.drums = false;
    const P = this.P, z = -(P.s - this.origin);
    if (kind === 'fall') {
      if (this.overSea) { this.audio.splash(); this.fx.burst(140, P.x, this.seaY, z - 1, this.inLava ? 0xff7a1a : C.cyan, 7, { up: 4, life: 1.4, grav: 12 }); } else this.audio.powerDown();
      this.flash.hit(this.inLava ? 0xff5a10 : this.overSea ? 0x00f0ff : { spikes: C.orange, forest: C.green }[this.here.kind] ?? 0x00f0ff, 0.5);
      this.input.pulse(0.8, 200);
    } else if (kind === 'vibe') {
      this.audio.powerDown();
      this.flash.hit(C.purple, 0.6);
      this.input.pulse(0.6, 500);
    } else {
      this.audio.crash();
      this.ship.visible = false;
      this.fx.burst(120, P.x, P.y + 0.4, z - 0.6, C.magenta, 12, { life: 1.6, grav: 10 });
      this.fx.burst(90, P.x, P.y + 0.4, z - 0.6, C.cyan, 9, { life: 1.6, grav: 10 });
      this.fx.burst(60, P.x, P.y + 0.4, z - 0.6, C.orange, 14, { life: 1.0, grav: 6 });
      this.flash.hit(['spikes', 'fire', 'rubble'].includes(kind) ? 0xff1f4b : 0xffffff, 0.85);
      this.input.pulse(1, 400);
    }
    const sc = this.score();
    this.newBest = sc > this.best && !this.practice;
    if (this.newBest) { this.best = sc; localStorage.setItem(BEST_KEY, String(sc)); }
  }

  // ── physics ─────────────────────────────────────────────────────────────────

  near(s) {
    const out = [];
    const a = Math.floor((s - HD) / ROW) - 1, b = Math.floor((s + HD) / ROW) + 1;
    for (let i = a; i <= b; i++) { const row = this.track.rows.get(i); if (row) out.push(row); }
    return out;
  }

  hits(b, x, y, s) {
    return x + HW > b.x0 && x - HW < b.x1 && y + PH > b.y0 + 1e-3 && y < b.y1 - 1e-3 && s + HD > b.s0 && s - HD < b.s1;
  }

  bump(strength, x, side) {
    const P = this.P;
    // only a fresh hit counts: sliding along a wall you're already touching is free
    const fresh = P.wallT > 0.3;
    P.wallT = 0;
    if (!fresh || P.bumpCd > 0 || strength < 2) return;
    P.bumpCd = 0.25;
    P.speed *= PLAYER.bumpSlow;
    this.audio.bump(strength);
    this.flash.hit(0xff8a1a, 0.18);
    (side < 0 ? this.input.left : this.input.right).pulse(0.7, 70);
    this.fx.burst(24, x, P.y + 0.4, -(P.s - this.origin) - 0.4, C.orange, 4, { life: 0.5, grav: 6, drift: { x: 0, z: 0 } });
  }

  step(h) {
    const P = this.P;
    const rows = this.near(P.s);
    const smash = (row, b) => {
      if (!this.shield || !b.column) return false;
      this.smash(row, b);
      return true;
    };

    // across: walls and columns shove you sideways
    P.x += P.vx * h;
    for (const row of rows) for (const b of row.solids) {
      if (!this.hits(b, P.x, P.y, P.s)) continue;
      const pl = (P.x + HW) - b.x0, pr = b.x1 - (P.x - HW);
      if (smash(row, b)) continue;
      const v = Math.abs(P.vx);
      if (pl < pr) { P.x -= pl + 1e-4; this.bump(v, P.x + HW, 1); } else { P.x += pr + 1e-4; this.bump(v, P.x - HW, -1); }
      P.vx = 0;
    }

    // up and down
    P.vy -= GRAVITY * h;
    P.y += P.vy * h;
    let landed = false;
    for (const row of rows) for (const b of row.solids) {
      if (!this.hits(b, P.x, P.y, P.s)) continue;
      if (P.vy <= 0) { P.y = b.y1; landed = true; } else P.y = b.y0 - PH;
      P.vy = 0;
    }
    if (this.shield && P.vy <= 0 && P.y <= 0) { P.y = 0; P.vy = 0; landed = true; }   // glide over gaps
    if (landed && !P.grounded && P.airT > 0.25) { this.audio.bump(2.5); this.input.pulse(0.3, 40); }
    P.grounded = landed;
    P.airT = landed ? 0 : (P.airT || 0) + h;

    // forward: a face you hit square on kills you; a glancing one nudges you aside
    P.s += P.speed * h;
    for (const row of rows) for (const b of row.solids) {
      if (!this.hits(b, P.x, P.y, P.s)) continue;
      if (smash(row, b)) continue;
      const up = b.y1 - P.y;
      if (up > 0 && up < PLAYER.mantle) { P.y = b.y1; P.vy = Math.max(0, P.vy); continue; }
      const pl = (P.x + HW) - b.x0, pr = b.x1 - (P.x - HW);
      if (this.shield || Math.min(pl, pr) < PLAYER.glance) {
        if (pl < pr) P.x -= pl + 1e-3; else P.x += pr + 1e-3;
        this.bump(6, P.x, pl < pr ? 1 : -1);
      } else { this.die('crash'); return; }
    }

    if (!this.shield) for (const row of rows) for (const hz of row.hazards) {
      if (P.x + HW > hz.x0 && P.x - HW < hz.x1 && P.y < hz.y1 && P.s + HD > hz.s0 && P.s - HD < hz.s1) { this.die(hz.by ?? 'spikes'); return; }
    }
    if (P.y < (this.overSea ? this.seaY + PLAYER.deathDrop : lostBelow(this.here.kind))) this.die('fall');
  }

  // ── boost ───────────────────────────────────────────────────────────────────

  // One crystal is enough. A boost uses all you have, and more make it last disproportionately longer.
  get boostReady() { return this.charge > 0 && !this.shield; }

  fireBoost() {
    const P = this.P;
    if (!this.boostReady || P.y < -0.5) return;
    this.size = this.charge - 1;
    this.charge = 0;
    this.boostT = BOOST.time[this.size];
    this.shield = true;
    P.y = Math.max(0, P.y);
    this.audio.boost();
    this.flash.hit(C.green, 0.3);
    this.input.pulse(0.9, 250);
  }

  tickBoost(dt) {
    if (!this.shield) return;
    const P = this.P;
    this.boostT = Math.max(0, this.boostT - dt);
    // the shield holds until you're back at normal speed with a clear bit of floor in front
    if (this.boostT <= 0 && P.grounded && P.speed <= speedAt(P.s) + 0.5 && this.clearAhead()) { this.shield = false; this.shockwave(); return; }
    if (this.time - (this.trailT || 0) > 0.03) {
      this.trailT = this.time;
      this.fx.burst(3, P.x + (Math.random() - 0.5) * 0.8, P.y + 0.3, -(P.s - this.origin) + 1, C.green, 2, { life: 0.5, grav: 0 });
    }
    this.guide();
  }

  // Floor under you and for the next half second?
  clearAhead() {
    const P = this.P, far = P.s + HD + P.speed * 0.5;
    for (let i = Math.floor((P.s - HD) / ROW); i <= Math.floor(far / ROW); i++) {
      const row = this.track.rows.get(i);
      if (row && !row.floor.some(f => P.x - HW > f[0] && P.x + HW < f[1])) return false;
    }
    return true;
  }

  // The end of a boost: a shockwave clears the pillars and spikes from the next stretch, so you
  // always get time to take the controls back.
  shockwave() {
    const P = this.P, last = Math.floor((P.s + P.speed * BOOST.clear[this.size]) / ROW);
    for (let i = Math.floor((P.s - HD) / ROW); i <= last; i++) {
      const row = this.track.rows.get(i);
      if (!row) continue;
      for (const b of row.solids.filter(o => o.column)) {
        this.track.smash(row, b);
        this.fx.burst(25, (b.x0 + b.x1) / 2, 1.2, -((b.s0 + b.s1) / 2 - this.origin), C.magenta, 8, { life: 0.9, grav: 8 });
      }
      this.track.clearSpikes(row);
    }
    this.audio.bump(8);
    this.flash.hit(C.green, 0.15);
    this.input.pulse(0.5, 120);
  }

  // Walls can't be smashed, so while boosting you're steered round the ones that jut into your
  // path. Once the boost has run out you're steered back over the floor too, to come down on it.
  guide() {
    const P = this.P;
    let lo = -1e9, hi = 1e9;
    for (let i = Math.floor(P.s / ROW); i * ROW < P.s + P.speed * 0.7; i++) {
      const row = this.track.rows.get(i);
      if (!row || (!row.walls && this.boostT > 0)) continue;
      let [f0, f1] = [row.eL, row.eR];
      if (this.boostT <= 0 && row.floor.length) {
        // the nearest piece of floor
        const off = f => Math.max(f[0] - P.x, P.x - f[1], 0);
        [f0, f1] = row.floor.reduce((m, f) => (off(f) < off(m) ? f : m));
      }
      const a = f0 + HW + 0.2, b = f1 - HW - 0.2;
      if (Math.max(lo, a) > Math.min(hi, b)) break;
      lo = Math.max(lo, a); hi = Math.min(hi, b);
      const t = Math.max(0.1, (row.s0 - P.s - HD) / P.speed - 0.05);
      if (P.x < a) P.vx = Math.max(P.vx, Math.min(16, (a - P.x) / t));
      if (P.x > b) P.vx = Math.min(P.vx, Math.max(-16, (b - P.x) / t));
    }
  }

  smash(row, b) {
    const P = this.P;
    this.track.smash(row, b);
    this.audio.bump(8);
    this.input.pulse(0.7, 60);
    const x = (b.x0 + b.x1) / 2, z = -((b.s0 + b.s1) / 2 - this.origin);
    const drift = { x: 0, z: -P.speed * 0.7 };
    this.fx.burst(40, x, P.y + 1, z, C.magenta, 9, { life: 0.9, grav: 8, drift });
    this.fx.burst(20, x, P.y + 2.5, z, C.green, 7, { life: 0.8, grav: 8, drift });
  }

  // ── crystals ────────────────────────────────────────────────────────────────

  loseVibe(n) {
    this.vibe = Math.max(0, this.vibe - n);
    if (this.vibe <= 0) this.die('vibe');
  }

  // Vibe runs down all the time, except while you're boosting.
  tickVibe(dt) {
    if (this.shield) return;
    const [slow, fast] = VIBE.drain, k = (speedAt(this.P.s) - SPEED.min) / (SPEED.max - SPEED.min);
    this.loseVibe((slow + (fast - slow) * k) * dt);
  }

  miss(c) {
    c.missed = true;
    if (c.kind !== 'cyan' || this.shield) return;
    this.missed++;
    this.combo = 0;
    this.loseVibe(VIBE.miss);
    if (this.state !== 'run') return;
    this.audio.miss();
    this.flash.hit(C.purple, 0.16);
    this.input.pulse(0.5, 90);
  }

  collect(c) {
    c.alive = false;
    this.crystals++;
    this.bonus += (c.kind === 'gold' ? 250 : 100) * this.mult();
    this.combo++;
    this.vibe = Math.min(100, this.vibe + VIBE[c.kind]);
    if (c.kind === 'boost' && this.charge < FULL) {
      this.charge++;
      this.audio.boostReady(this.charge / FULL);
    }
    this.audio.crystal(this.combo, c.kind === 'gold');
    this.flash.hit(c.c, 0.08);
    this.input.pulse(0.35, 30);
    this.fx.burst(30, c.x, c.y, -(c.s - this.origin), c.c, 5, { life: 0.6, grav: 2 });
  }

  // x2 after 4 crystals without missing a cyan one, up to x5
  mult() { return 1 + Math.min(4, Math.floor(this.combo / 4)); }

  // from: where you were at the start of the frame, so none are skipped at speed
  crystalsNear(from) {
    const P = this.P, hands = [];
    if (this.xr) for (const h of this.input.hands) if (h.connected) {
      h.ray.getWorldPosition(_w);
      hands.push({ x: _w.x, y: _w.y, s: this.origin - _w.z });
    }
    for (const row of this.near(P.s)) for (const c of row.crystals) {
      if (!c.alive || c.missed) continue;
      const off = (s0, s1) => (c.s < s0 ? c.s - s0 : c.s > s1 ? c.s - s1 : 0);
      const dx = c.x - P.x, dy = c.y - (P.y + 0.6), ds = off(from, P.s);
      if (dx * dx + dy * dy + ds * ds < 1.1 * 1.1) { this.collect(c); continue; }
      for (const h of hands) {
        const ex = c.x - h.x, ey = c.y - h.y, es = off(h.s - (P.s - from), h.s);
        if (ex * ex + ey * ey + es * es < VR.punchRadius * VR.punchRadius) { this.collect(c); break; }
      }
      if (c.alive && c.s < P.s - 1.3) { this.miss(c); if (this.state !== 'run') return; }
    }
  }

  // ?auto: follows the generator's safe lane, jumps gaps and spike rows, and fires full boosts
  // (?auto=1 or 2: with that many crystals, ?auto=noboost: never). For soak tests.
  autopilot() {
    const P = this.P;
    if (this.charge >= this.autoBoost) this.fireBoost();
    const ahead = this.track.rows.get(Math.floor((P.s + 3) / ROW));
    let lane = ahead ? ahead.lane : P.x;
    // on another piece of floor from the lane: jump over if it's near enough, or wait for a way across
    const on = (f, x) => x > f[0] && x < f[1];
    const mine = ahead?.floor.find(f => on(f, P.x)), its = ahead?.floor.find(f => on(f, lane));
    if (mine && its && mine !== its && !this.shield) {
      const right = its[0] > mine[1], sea = right ? its[0] - mine[1] : mine[0] - its[1];
      const toEdge = right ? mine[1] - P.x : P.x - mine[0];
      if (sea > 5.2) lane = clamp(lane, mine[0] + 1, mine[1] - 1);
      else if (toEdge < 0.6 && Math.abs(P.vx) > 7) P.jumpBuf = PLAYER.jumpBuffer;
      else if (toEdge < 0.6 && P.grounded) lane = (mine[0] + mine[1]) / 2;   // too slow: take a run-up
    }
    const lead = 1 + P.speed * 0.1;
    for (let d = 1; d <= 8; d += 0.5) {
      const row = this.track.rows.get(Math.floor((P.s + HD + d) / ROW));
      if (!row) continue;
      const on2 = clamp(row.lane, P.x - 1.5, P.x + 1.5);   // where it's heading, not just where it is
      const onFloor = row.floor.some(f => P.x > f[0] && P.x < f[1]);
      const spiky = row.hazards.some(hz => hz.s0 - (P.s + HD) < lead && hz.s0 > P.s && Math.max(P.x, on2) + HW > hz.x0 && Math.min(P.x, on2) - HW < hz.x1);
      if ((!onFloor && d < lead) || spiky) { P.jumpBuf = PLAYER.jumpBuffer; break; }
    }
    if (!P.grounded && this.steerWas) return this.steerWas;   // hold the stick over in the air
    const steer = clamp((lane - P.x) * 1.5, -1, 1);
    this.steerWas = mine && its && mine !== its ? steer : 0;
    return steer;
  }

  // Head tracking in VR: hop to jump, lean to strafe.
  bodyInput(dt) {
    if (!this.xr) return 0;
    const hd = this.head, cam = this.camera.position;
    hd.cd -= dt;
    if (hd.prevY !== null && dt > 0) hd.vy += ((cam.y - hd.prevY) / dt - hd.vy) * 0.5;
    hd.prevY = cam.y;
    if (Math.abs(hd.vy) < 0.2) hd.baseY += (cam.y - hd.baseY) * Math.min(1, dt * 1.5);
    if (this.opts.hop && hd.cd <= 0 && hd.vy > VR.hopSpeed && cam.y > hd.baseY + 0.04) {
      this.P.jumpBuf = PLAYER.jumpBuffer; hd.cd = 0.6;
    }
    if (!this.opts.lean) return 0;
    const off = cam.x - hd.zeroX;
    return Math.sign(off) * clamp((Math.abs(off) - VR.leanDead) / (VR.leanFull - VR.leanDead), 0, 1);
  }

  update(dt) {
    const P = this.P, inp = this.input;
    let steer = clamp(inp.steer() + this.bodyInput(dt), -1, 1);
    if (inp.jumpPressed()) P.jumpBuf = PLAYER.jumpBuffer;
    if (this.auto && this.state === 'run') steer = this.autopilot();

    if (this.state !== 'run') return;
    if (inp.boostPressed()) this.fireBoost();
    P.vx += (steer * STRAFE - P.vx) * Math.min(1, dt * PLAYER.steerResponse);
    this.tickBoost(dt);
    const boosting = this.boostT > 0;
    const target = speedAt(P.s) * (boosting ? BOOST.speed : 1);
    P.speed = P.speed < target ? Math.min(target, P.speed + (boosting ? BOOST.up : PLAYER.recover) * dt)
      : Math.max(target, P.speed - BOOST.down[this.size] * dt);
    P.bumpCd -= dt;
    P.wallT = (P.wallT ?? 1) + dt;
    P.coyote = P.grounded ? PLAYER.coyote : P.coyote - dt;
    P.jumpBuf -= dt;
    if (P.jumpBuf > 0 && P.coyote > 0) {
      P.vy = JUMP_V; P.grounded = false; P.coyote = 0; P.jumpBuf = 0;
      this.jumps = (this.jumps || 0) + 1;
      this.audio.jump(); inp.pulse(0.2, 25);
    }
    const from = P.s;
    this.here = this.vary.at(P.s);
    const n = Math.max(1, Math.ceil(P.speed * dt / 0.25));
    for (let i = 0; i < n && this.state === 'run'; i++) this.step(dt / n);
    if (this.state === 'run') this.crystalsNear(from);
    if (this.state === 'run') this.tickVibe(dt);
    this.tickStorm(dt);

    const sec = sectorOf(P.s);
    if (sec.idx !== this.sector) {
      this.sector = sec.idx;
      this.audio.level = sec.idx;
      this.hueT = this.hueFor(sec.idx);
      this.audio.sector();
      this.showBanner(`SECTOR ${sec.idx + 1} · ${this.vary.title(sec.idx)}`);
    }
  }

  // ── frame ───────────────────────────────────────────────────────────────────

  frame() {
    const now = performance.now();
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) dt = 0;
    this.time += dt;
    const inp = this.input, xr = this.xr, P = this.P;
    inp.update(xr);

    // start / restart / pause
    const go = inp.keyPressed('Enter') || inp.keyPressed('Space') || inp.left.jumpPressed || inp.right.jumpPressed || inp.touch.jumpPressed;
    if (this.state === 'ready' && this.playing && go) this.start();
    else if (this.state === 'over' && this.overT > 0.6 && go) this.start();
    if (this.state === 'run' && (inp.keyPressed('Escape') || inp.keyPressed('KeyP'))) this.setPaused(!this.paused);
    if (inp.keyPressed('KeyM')) this.audio.setMuted(!this.audio.muted);
    if (inp.right.bPressed || inp.left.bPressed) this.recentre();

    this.update(dt);
    this.tickHue(dt);
    if (this.state === 'dying') {
      this.dyingT += dt;
      P.speed *= Math.max(0, 1 - dt * 3);
      P.s += P.speed * dt;
      if (this.deathKind === 'fall') { P.vy -= GRAVITY * dt; P.y = Math.max(this.overSea ? this.seaY - 3 : this.view.around.bed + 3, P.y + P.vy * dt); }
      if (this.dyingT > 1.6) { this.state = 'over'; this.overT = 0; this.setOverMsg(true); }
    }
    if (this.state === 'over') this.overT += dt;

    // grow the track ahead, drop it behind, and keep the origin near you
    const pr = Math.floor(P.s / ROW);
    this.track.ensure(pr + VIEW.planRows);
    this.track.prune(pr - VIEW.behindRows);
    while (P.s - this.origin > VIEW.rebase) { this.origin += VIEW.rebase; this.fx.shiftZ(VIEW.rebase); }
    this.here = this.vary.at(P.s);
    this.view.around.set(this.here.kind, this.seed);
    this.view.rebuild(this.track, this.origin, pr + VIEW.aheadRows);
    const dark = (this.view.cliff.update(this.track, P.s, this.origin, pr - VIEW.behindRows, pr + VIEW.aheadRows, this.scene.fog.color));
    this.setAir(dt, dark);
    this.caveAir.update(this.view.cliff.look, this.view.cliff.near, P.s, P.x, -(P.s - this.origin));
    this.view.around.update(this.track, P.s, this.origin, P.x, -(P.s - this.origin));
    this.storm.update(dt, this.track, this.origin, pr + VIEW.aheadRows, this.pending.filter(w => !w.rock));
    this.view.caveIn.update(dt, this.track, this.origin, pr + VIEW.aheadRows, this.pending.filter(w => w.rock), this.view.cliff.look);
    this.view.updateGems(this.track, this.origin, this.time);

    const z = -(P.s - this.origin);
    this.rig.position.set(P.x, P.y, z);
    this.placeShip(dt);
    if (!xr) this.placeDesktopCamera(dt);
    for (let i = 0; i < 2; i++) {
      const h = inp.hands[i], g = this.gloves[i];
      if (h.connected && h.ray && g.parent !== h.ray) h.ray.add(g);
      g.visible = xr && h.connected;
    }

    this.sky.position.set(P.x, P.y, z);
    const { cliff } = this.view, open = this.here.kind === 'sea';
    const caveSea = cliff.near && (cliff.flooded || cliff.look !== 'rock') && P.s < cliff.cave.s1 - 4;
    this.ocean.position.set(Math.round(P.x / 4) * 4, this.seaY, Math.round(z / 4) * 4);
    this.ocean.visible = open || caveSea;
    this.ocean.material.uniforms.uClip.value = open ? 0 : 1;   // only inside the cave
    this.surface.position.copy(this.ocean.position).setY(SEA_ABOVE);
    this.surface.visible = this.here.kind === 'reef';
    this.ocean.material.uniforms.uTime.value = this.time;
    this.skyMat.uniforms.uTime.value = TIME.value = this.time;
    this.wind.update(dt, this.state === 'run' || this.state === 'dying' ? P.speed : 2, this.time, P.x, z);
    this.fx.update(dt);
    this.flash.update(dt);
    this.audio.setWind(this.state === 'run' ? P.speed : 4, this.time);
    this.updateHud(dt);
    this.renderer.render(this.scene, this.camera);
    inp.endFrame();
  }

  placeShip(dt) {
    const P = this.P, s = this.ship;
    s.position.y = 0.15 + Math.sin(this.time * 6) * 0.03;
    s.rotation.z += (-P.vx / STRAFE * 0.4 - s.rotation.z) * Math.min(1, dt * 10);
    s.rotation.x = clamp(P.vy * 0.025, -0.25, 0.25);
    const pool = this.ship.userData.pool;
    pool.visible = s.visible && P.grounded;
    if (this.shield !== this.shipBoost) { this.shipBoost = this.shield; s.userData.setBoost(this.shield); }
  }

  placeDesktopCamera(dt) {
    const P = this.P, cam = this.camera;
    this.camX += (-P.vx * 0.06 - this.camX) * Math.min(1, dt * 4);
    cam.position.set(this.camX, 2.3 - Math.min(0, P.y) * 0.6 - P.y * 0.35, 5.2);
    this.rig.updateMatrixWorld(true);
    cam.lookAt(_v.set(P.x, P.y * 0.5 + 0.9, this.rig.position.z - 14));
    const fov = 72 + Math.max(0, P.speed - 17) * 0.35;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }
  }

  // ── HUD, banners and messages ──────────────────────────────────────────────

  showBanner(text) {
    this.banner.text = text; this.banner.t = 3;
    const el = document.getElementById('banner');
    el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  setPaused(v) {
    this.paused = v;
    document.getElementById('center').textContent = v ? 'PAUSED · Esc to resume' : '';
  }

  setOverMsg(on) {
    const el = document.getElementById('center');
    if (!on) { el.textContent = ''; return; }
    const why = this.why();
    el.innerHTML = `<b>${why}</b><br>${this.score().toLocaleString()} pts · ${Math.floor(this.P.s)} m · ${this.crystals} crystals<br>` +
      `${this.newBest ? 'NEW BEST!' : 'best ' + this.best.toLocaleString()}<br><span class="small">Space / tap jump to run again</span>`;
  }

  // What the vibe and boost gauges say, for both the dashboard and the desktop HUD.
  gauges() {
    const blink = Math.sin(this.time * 12) > 0;
    const xr = this.xr, touch = document.body.classList.contains('touch');
    const low = this.vibe <= VIBE.low;
    const vibe = { label: 'VIBE', v: this.vibe / 100, color: low ? (blink ? '#ff1f4b' : '#ff8a9e') : '#00f0ff', note: `${Math.round(this.vibe)}%` };
    // the boost bar is in thirds, one a crystal, and says how long a boost you'd get right now
    const boost = { label: 'BOOST', v: this.charge / FULL, color: '#4dff5a', note: `${this.charge}/${FULL}`, parts: FULL };
    if (this.shield) { boost.v = this.boostT / BOOST.time[this.size] * (this.size + 1) / FULL; boost.note = 'GO!'; }
    else if (this.boostReady) {
      boost.note = `${xr ? 'GRIP' : touch ? '⚡' : 'SHIFT'}: ${BOOST.time[this.charge - 1]} s`;
      if (this.charge === FULL && blink) boost.color = '#e8ffe0';
    }
    return [vibe, boost];
  }

  updateHud(dt) {
    const P = this.P, xr = this.xr;
    this.banner.t -= dt;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; }
    const sc = this.score();
    const sec = sectorOf(P.s);
    const pts = `${sc.toLocaleString()} PTS${this.mult() > 1 ? ` ×${this.mult()}` : ''}`;
    const stats = `S${sec.idx + 1} · ${Math.floor(P.s).toLocaleString()} m · ◆ ${this.crystals} · ${Math.round(P.speed * 3.6)} km/h`;
    const gauges = this.gauges();
    this.audio.setVibe(this.state === 'dying' && this.deathKind !== 'vibe' ? 1 : this.vibe / 100);
    gauges.forEach((b, i) => {
      const el = this.gaugeEls[i];
      el.style.color = b.color;
      el.children[0].textContent = b.label; el.children[1].textContent = b.note;
      el.children[2].firstElementChild.style.width = `${b.v * 100}%`;
    });
    const dom = document.getElementById('stats');
    dom.textContent = `${pts}\n${stats}\n${this.vary.title(sec.idx)}${params.has('stats') ? `\n${this.fps.toFixed(0)} fps · ${this.renderer.info.render.calls} draws` : ''}`;

    this.hud.mesh.visible = xr && this.state !== 'ready';
    if (this.hud.mesh.visible) this.hud.draw(dt, pts, stats, gauges);

    let lines = null;
    if (this.state === 'ready') lines = ['# NEON CANYON', 'Pull a trigger to run', 'Stick or lean: strafe', 'Trigger / A / X or hop: jump', 'Your vibe drains: grab cyan crystals', 'Squeeze a grip: BOOST. 3 greens = 4×', 'B / Y: re-centre'];
    else if (this.state === 'over') {
      const why = this.why();
      lines = [`# ${why}`, `${sc.toLocaleString()} pts · ${Math.floor(P.s)} m`, `${this.crystals} crystals`, this.newBest ? 'NEW BEST!' : `best ${this.best.toLocaleString()}`, 'Pull a trigger to run again'];
    } else if (this.banner.t > 0) lines = this.banner.text.split(' · ').map((t, i) => (i ? t : `# ${t}`));
    else if (this.paused) lines = ['# PAUSED'];
    this.msg.mesh.visible = xr && !!lines;
    if (this.msg.mesh.visible) this.msg.lines(lines, { top: 112, size: 44, lh: 62, big: 78 });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  setupDom() {
    const overlay = document.getElementById('overlay');
    const vrBtn = document.getElementById('enter-vr');
    const deskBtn = document.getElementById('enter-desktop');
    const status = document.getElementById('xr-status');
    document.getElementById('build').textContent = BUILD;
    this.gaugeEls = [...document.querySelectorAll('#gauges .gauge')];
    this.gaugeEls[1].style.setProperty('--parts', FULL);
    const hop = document.getElementById('opt-hop'), lean = document.getElementById('opt-lean');
    hop.checked = this.opts.hop; lean.checked = this.opts.lean;
    const save = () => { this.opts.hop = hop.checked; this.opts.lean = lean.checked; localStorage.setItem('neon-canyon-opts', JSON.stringify(this.opts)); };
    hop.addEventListener('change', save); lean.addEventListener('change', save);

    const from = document.getElementById('opt-sector');
    GENS.forEach((g, i) => from.add(new Option(`${i + 1} · ${g.name}`, i)));
    if (this.startSector < GENS.length) from.value = this.startSector;
    const again = () => { if (this.state === 'ready' || this.state === 'over') { this.newRun(); this.state = 'ready'; this.setOverMsg(null); } };
    from.addEventListener('change', () => {
      this.startSector = Number(from.value);
      again();
    });

    for (const [id, key, all] of [['opt-around', 'surroundings', SURROUNDINGS], ['opt-cave', 'cave', CAVES], ['opt-weather', 'weather', IN_CAVE]]) {
      const el = document.getElementById(id);
      el.add(new Option('AS IT COMES', ''));
      for (const k of Object.keys(all)) el.add(new Option(all[k].name || { sea: 'OPEN SEA', rock: 'BARE ROCK', clear: 'CLEAR', haze: 'HAZE / BLACKOUT', storm: 'STORM / CAVE-IN' }[k], k));
      el.value = this.force[key];
      el.addEventListener('change', () => { this.force[key] = el.value; again(); });
    }

    const show = v => { overlay.classList.toggle('hidden', !v); document.body.classList.toggle('playing', !v); this.playing = !v; };
    this.playing = false;
    deskBtn.addEventListener('click', () => { show(false); this.start(); document.getElementById('c').focus(); });
    if (params.has('play')) { show(false); if (!params.has('idle')) this.start(); }

    // a session that loses focus (Quest menu) pauses the run
    if (!navigator.xr) {
      vrBtn.disabled = true;
      status.textContent = 'WebXR isn’t available here. Open this page in the Meta Quest browser (HTTPS or localhost).';
      return;
    }
    navigator.xr.isSessionSupported('immersive-vr').then(ok => {
      vrBtn.disabled = !ok;
      status.textContent = ok ? 'Headset ready. Stand with a little room either side, then ENTER VR.' : 'This browser can’t do immersive VR. Try the Quest browser, or play on desktop.';
    }).catch(() => { vrBtn.disabled = true; });

    vrBtn.addEventListener('click', async () => {
      this.audio.init();
      try {
        const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
        await this.renderer.xr.setSession(session);
        show(false);
        if (this.state !== 'ready') { this.newRun(); this.state = 'ready'; }
        this.setOverMsg(null);
        session.addEventListener('visibilitychange', () => {
          if (this.state === 'run') this.setPaused(session.visibilityState !== 'visible');
        });
        session.addEventListener('end', () => {
          show(true);
          this.setPaused(false);
          if (this.state === 'run') this.die('crash');
          this.camera.position.set(0, 0, 0);
          this.camera.rotation.set(0, 0, 0);
        });
      } catch (e) {
        console.error(e);
        status.textContent = 'Could not start VR: ' + e.message;
      }
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    const g = window.game = new Game();
    // for tests and screenshots
    window.__canyon = {
      game: g,
      get P() { return g.P; },
      get state() { return g.state; },
      teleport(s, x = null) { g.P.s = s; g.sector = sectorOf(s).idx; g.setHue(g.hueFor(g.sector)); if (x !== null) g.P.x = x; g.track = g.makeTrack(); g.origin = Math.floor(s / VIEW.rebase) * VIEW.rebase; g.track.ensure(Math.floor(s / ROW) + VIEW.planRows); g.pending = []; g.settleAir(); },
      // run the game without drawing, at a fixed 60 Hz, for soak tests
      sim(seconds) {
        const dt = 1 / 60;
        for (let t = 0; t < seconds && g.state === 'run'; t += dt) {
          g.update(dt);
          const pr = Math.floor(g.P.s / ROW);
          g.track.ensure(pr + VIEW.planRows); g.track.prune(pr - VIEW.behindRows);
          while (g.P.s - g.origin > VIEW.rebase) g.origin += VIEW.rebase;
        }
        return { state: g.state, kind: g.deathKind, s: g.P.s, x: g.P.x, y: g.P.y, crystals: g.crystals, missed: g.missed, vibe: g.vibe };
      },
      restart(seed) { g.newRun(seed); g.state = 'ready'; g.start(); },
    };
  } catch (e) {
    console.error(e);
    const s = document.getElementById('xr-status');
    if (s) s.textContent = 'Startup error: ' + e.message;
  }
});
