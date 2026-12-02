import * as THREE from 'three';

export const smoother = (x) =>
  x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10);

export const whipEase = (x) =>
  x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

const V = (a) => (a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]));

export class CamPath {
  constructor(keys, { fps = 30, creep = 0.25, drift = 0.12 } = {}) {
    this.keys = keys
      .map((k) => ({
        ...k,
        pos: V(k.pos),
        look: V(k.look),
        fov: k.fov ?? 50,
        roll: k.roll ?? 0,
        move: k.move ?? 'glide',
        dur: k.dur ?? 1.0
      }))
      .sort((a, b) => a.t - b.t);
    this.fps = fps;
    this.creep = creep;
    this.drift = drift;
    this.kicks = [];
    this.punches = [];
    this.moving = 0;
    this.isCut = false;
    this._lookOff = new THREE.Vector3();
  }

  kick(t, amp = 1) {
    this.kicks.push({ t, amp });
  }

  punch(t, fovDrop = 5.5, dur = 0.36) {
    this.punches.push({ t, fovDrop, dur });
  }

  _crept(a, t) {
    const c = a.creep ?? this.creep;
    const f = Math.max(0, (t - a.t) * this.fps);
    return a.fov * Math.pow(1 - c / 100, f);
  }

  _drifted(a, i, t) {
    const fwd = a.look.clone().sub(a.pos).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    else right.normalize();
    const sp = (a.drift ?? this.drift) * (i % 2 ? -1 : 1) * Math.min(1, a.pos.distanceTo(a.look) / 4);
    const off = right.multiplyScalar(sp * Math.max(0, t - a.t));
    this._lookOff = off.clone().multiplyScalar(0.85);
    return a.pos.clone().add(off);
  }

  _fin(pos, look, fov, roll, t) {
    let sx = 0;
    let sy = 0;
    for (const k of this.kicks) {
      const f = Math.floor((t - k.t) * this.fps);
      if (f >= 0 && f <= 6) {
        const d = (1 - f / 7) * k.amp * 0.05 * (f % 2 ? -1 : 1);
        sx += d;
        sy += d * 0.6;
      }
    }
    const outPos = pos.clone();
    const outLook = look.clone();
    if (sx !== 0 || sy !== 0) {
      const fwd = outLook.clone().sub(outPos).normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      outPos.addScaledVector(right, sx);
      outPos.y += sy;
      outLook.addScaledVector(right, sx * 0.5);
      outLook.y += sy * 0.5;
    }
    let fovDelta = 0;
    for (const p of this.punches) {
      const dt = t - p.t;
      if (dt >= 0 && dt <= p.dur) {
        const u = dt / p.dur;
        fovDelta -= p.fovDrop * (1 - u) * (1 - u);
      }
    }
    return { pos: outPos, look: outLook, fov: Math.max(24, fov + fovDelta), roll: roll + sx * 20 };
  }

  at(t) {
    const ks = this.keys;
    this.moving = 0;
    this.isCut = false;
    if (!ks.length) {
      return this._fin(new THREE.Vector3(0, 2, 6), new THREE.Vector3(0, 2, 0), 50, 0, t);
    }

    let i = 0;
    for (let k = 0; k < ks.length; k++) {
      if (ks[k].t <= t) i = k;
      else break;
    }
    const a = ks[i];
    const b = ks[i + 1];

    if (b && b.move === 'cut') {
      if (Math.abs(t - b.t) < 0.5 / this.fps) this.isCut = true;
    }

    if (b && b.move !== 'cut') {
      const dur = Math.max(1 / this.fps, b.dur);
      const start = b.t - dur;
      if (t >= start && t <= b.t) {
        const x = (t - start) / dur;
        const isWhip = b.move === 'whip';
        const e = isWhip ? whipEase(x) : smoother(x);
        this.moving = isWhip ? Math.sin(Math.PI * x) : 0;

        const posA = this._drifted(a, i, start);
        const lookA = a.look.clone().add(this._lookOff);
        const fovA = this._crept(a, start);
        const dist = a.pos.distanceTo(b.pos);

        if (isWhip && dist > 30) {
          // 30 m'den uzak setler arasi bosluk gostermeyen otomatik whip pan
          const angle = (42 * Math.PI) / 180;
          if (x < 0.5) {
            const k = whipEase(x * 2);
            const dir = lookA.clone().sub(posA);
            dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle * k);
            return this._fin(posA, posA.clone().add(dir), fovA + 10 * k, a.roll, t);
          } else {
            const k = whipEase((x - 0.5) * 2);
            const dir = b.look.clone().sub(b.pos);
            dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), -angle * (1 - k));
            return this._fin(b.pos, b.pos.clone().add(dir), b.fov + 10 * (1 - k), b.roll, t);
          }
        }

        const pos = posA.clone().lerp(b.pos, e);
        const look = lookA.clone().lerp(b.look, e);
        const fov = fovA + (b.fov - fovA) * e;
        const roll = a.roll + (b.roll - a.roll) * e;
        return this._fin(pos, look, fov, roll, t);
      }
    }

    const pos = this._drifted(a, i, t);
    const look = a.look.clone().add(this._lookOff);
    const fov = this._crept(a, t);
    return this._fin(pos, look, fov, a.roll, t);
  }
}
