// Input: XR controllers, keyboard, a desktop gamepad, and touch buttons.
// Controllers are children of the rig, so their poses are rig-local.
import * as THREE from 'three';

class Hand {
  constructor(side) {
    this.side = side;
    this.connected = false;
    this.source = null;
    this.ray = null; this.grip = null;
    this.pos = new THREE.Vector3();
    this.trigger = 0; this.thumbX = 0;
    this.jump = false; this.jumpPressed = false;
    this.b = false; this.bPressed = false;
    this.squeeze = false; this.squeezePressed = false;
  }
  pulse(intensity, ms) {
    const act = this.source?.gamepad?.hapticActuators?.[0];
    if (!act) return;
    try { act.pulse(Math.min(1, Math.max(0, intensity)), ms); } catch (e) { /* not supported */ }
  }
}

export class Input {
  constructor(renderer, rig) {
    this.left = new Hand('left');
    this.right = new Hand('right');
    this.hands = [this.left, this.right];
    this.keys = new Set();
    this.pressed = new Set();
    this.touch = { left: false, right: false, jump: false, jumpPressed: false, boost: false, boostPressed: false };
    this.padBoost = false; this.padBoostPressed = false;
    this.padJump = false; this.padJumpPressed = false; this.padX = 0;

    for (let i = 0; i < 2; i++) {
      const ray = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
      rig.add(ray); rig.add(grip);
      ray.addEventListener('connected', (e) => {
        if (!e.data || e.data.hand) return;
        const h = e.data.handedness === 'left' ? this.left : this.right;
        h.ray = ray; h.grip = grip; h.source = e.data; h.connected = true;
        ray.userData.hand = h;
      });
      ray.addEventListener('disconnected', () => {
        const h = ray.userData.hand;
        if (h) { h.connected = false; h.source = null; }
      });
    }

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code); this.pressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    // On-screen buttons for phones and tablets.
    for (const [id, k] of [['t-left', 'left'], ['t-right', 'right'], ['t-jump', 'jump'], ['t-boost', 'boost']]) {
      const el = document.getElementById(id);
      if (!el) continue;
      const on = (e) => { e.preventDefault(); if (k === 'jump' && !this.touch.jump) this.touch.jumpPressed = true; if (k === 'boost' && !this.touch.boost) this.touch.boostPressed = true; this.touch[k] = true; };
      const off = (e) => { e.preventDefault(); this.touch[k] = false; };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    }
  }

  key(code) { return this.keys.has(code); }
  keyPressed(code) { return this.pressed.has(code); }

  update(xr) {
    for (const h of this.hands) {
      h.jumpPressed = h.bPressed = h.squeezePressed = false;
      if (!h.connected || !h.source) continue;
      h.pos.copy(h.ray.position);
      const gp = h.source.gamepad;
      if (!gp) continue;
      const btn = k => (gp.buttons[k] ? gp.buttons[k].value || (gp.buttons[k].pressed ? 1 : 0) : 0);
      const ax = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] || 0);
      h.thumbX = Math.abs(ax) > 0.15 ? ax : 0;
      h.trigger = btn(0);
      const j = h.trigger > 0.6 || btn(4) > 0.5;   // trigger or A / X
      h.jumpPressed = j && !h.jump; h.jump = j;
      const b = btn(5) > 0.5;                       // B / Y
      h.bPressed = b && !h.b; h.b = b;
      const sq = btn(1) > 0.6;                      // grip
      h.squeezePressed = sq && !h.squeeze; h.squeeze = sq;
    }
    // A plain gamepad on a desktop.
    this.padJumpPressed = this.padBoostPressed = false; this.padX = 0;
    if (!xr && navigator.getGamepads) {
      for (const gp of navigator.getGamepads()) {
        if (!gp) continue;
        const x = gp.axes[0] || 0;
        if (Math.abs(x) > 0.2) this.padX = x;
        if (gp.buttons[14]?.pressed) this.padX = -1;
        if (gp.buttons[15]?.pressed) this.padX = 1;
        const j = !!(gp.buttons[0]?.pressed || gp.buttons[1]?.pressed);
        if (j && !this.padJump) this.padJumpPressed = true;
        this.padJump = j;
        const bo = !!(gp.buttons[2]?.pressed || gp.buttons[5]?.pressed);
        if (bo && !this.padBoost) this.padBoostPressed = true;
        this.padBoost = bo;
        if (gp.buttons[9]?.pressed && !this.padStart) this.pressed.add('Enter');
        this.padStart = !!gp.buttons[9]?.pressed;
      }
    }
  }

  // -1..1 left/right from everything but head lean.
  steer() {
    let s = 0;
    if (this.key('KeyA') || this.key('ArrowLeft') || this.touch.left) s -= 1;
    if (this.key('KeyD') || this.key('ArrowRight') || this.touch.right) s += 1;
    s += this.padX;
    for (const h of this.hands) if (Math.abs(h.thumbX) > Math.abs(s)) s = h.thumbX;
    return Math.max(-1, Math.min(1, s));
  }

  jumpPressed() {
    return this.keyPressed('Space') || this.keyPressed('KeyW') || this.keyPressed('ArrowUp') ||
      this.touch.jumpPressed || this.padJumpPressed || this.left.jumpPressed || this.right.jumpPressed;
  }

  boostPressed() {
    return this.keyPressed('ShiftLeft') || this.keyPressed('ShiftRight') || this.keyPressed('KeyE') ||
      this.touch.boostPressed || this.padBoostPressed || this.left.squeezePressed || this.right.squeezePressed;
  }

  pulse(v, ms) { this.left.pulse(v, ms); this.right.pulse(v, ms); }

  endFrame() { this.pressed.clear(); this.touch.jumpPressed = this.touch.boostPressed = false; }
}
