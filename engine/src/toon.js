import * as THREE from 'three';

export const PLUM = '#2a1a2c';
const CW = 768;
const CH = 1184;
const TOP = 160;
const SOLE = 1000;
const RES = 1.5;
const OUT = 13;
const THIN = 7.5;
const HEAVY = 10.5;
const LIMB = 13;

const EXPRS = {
  neutral:   { eye: 'lid',   lid: 0.30, lt:  0.00, by: -0.27, bt:  0.00, bc: 0.5, mouth: 'flat' },
  smile:     { eye: 'lid',   lid: 0.22, lt: -0.03, by: -0.29, bt: -0.06, bc: 0.9, mouth: 'smile' },
  smug:      { eye: 'lid',   lid: 0.47, lt: -0.03, by: -0.26, bt: -0.04, bc: 0.6, mouth: 'smirk' },
  focused:   { eye: 'lid',   lid: 0.40, lt:  0.10, by: -0.21, bt:  0.17, bc: 0.3, mouth: 'flat' },
  angry:     { eye: 'lid',   lid: 0.38, lt:  0.24, by: -0.18, bt:  0.38, bc: 0.2, mouth: 'frown' },
  proud:     { eye: 'lid',   lid: 0.36, lt: -0.05, by: -0.30, bt: -0.10, bc: 0.9, mouth: 'smile' },
  surprised: { eye: 'round', lid: 0.00, lt:  0.00, by: -0.37, bt: -0.06, bc: 1.3, mouth: 'o' },
  worried:   { eye: 'round', lid: 0.00, lt:  0.00, by: -0.33, bt: -0.34, bc: 0.4, mouth: 'wavy' },
  laugh:     { eye: 'arc',   lid: 0.00, lt:  0.00, by: -0.30, bt: -0.12, bc: 1.0, mouth: 'grin' },
  grin:      { eye: 'oval',  lid: 0.00, lt:  0.00, by: -0.33, bt: -0.08, bc: 1.0, mouth: 'grin' }
};

export function flap(env, t, fps = 30) {
  const i = Math.floor(t * fps);
  const a = env?.[i] || 0;
  if (a < 0.08) return 0;
  const phase = (i % 3) / 2;
  return Math.min(1, a * 1.25) * (phase < 0.9 ? 1 : 0.25);
}

export function blinkAt(t, seed = 1, swaps = [], fps = 30) {
  const shape = (f) => (f < 0 || f > 3 ? 0 : f === 0 || f === 3 ? 0.5 : 1);
  let v = 0;
  for (const ts of swaps) v = Math.max(v, shape(Math.round((t - ts) * fps) + 2));
  let s = seed * 7.31;
  let start = 0.5 + (seed % 3) * 0.35;
  while (start < t + 0.2) {
    v = Math.max(v, shape(Math.floor((t - start) * fps + 1e-6)));
    s = (s * 9301 + 49297) % 233280;
    start += 0.9 + (s / 233280) * 1.5;
  }
  return v;
}

function eggPath(cx, cy, w, h, { nT = 1.75, nB = 2.3, egg = -0.11, look = 0 } = {}) {
  const p = new Path2D();
  const steps = 72;
  const rx = w * 0.5;
  const ry = h * 0.5;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const n = sa < 0 ? nT : nB;
    const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / n);
    const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / n);
    const taper = 1 + egg * sy;
    const bulge = 1 + look * 0.055 * sx * (sa > -0.2 ? 1 : 0.4);
    const x = cx + sx * rx * taper * bulge;
    const y = cy + sy * ry;
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

function quantKey(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number') out[k] = Math.round(v * 40);
    else if (Array.isArray(v)) out[k] = v.map((n) => (typeof n === 'number' ? Math.round(n * 40) : n));
    else if (v && typeof v === 'object') out[k] = quantKey(v);
    else out[k] = v;
  }
  return JSON.stringify(out);
}

export class Toon {
  constructor(scene, spec = {}) {
    this.spec = {
      height: 1.72,
      seed: 1,
      robe: '#394670',
      sash: '#b8424b',
      hat: 'turban', // turban | kavuk | fez | none | hood | cap
      hatColor: '#f0e8da',
      beard: 'none', // none | short | long | mustache
      beardColor: '#d8d4e0',
      headW: 276,
      headH: 258,
      ...spec
    };

    const r = ((Math.sin(this.spec.seed * 12.9898) * 43758.5453) % 1 + 1) % 1 - 0.5;
    this.var = {
      egg: -0.11 + r * 0.06,
      nT: 1.75 + r * 0.24,
      nB: 2.3 + r * 0.24,
      r: 1 + r * 0.05
    };

    this.canvas = document.createElement('canvas');
    this.canvas.width = CW;
    this.canvas.height = CH;
    this.ctx = this.canvas.getContext('2d');

    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;

    // 3.55 kafa boyu, SOLE-TOP = 840 design px -> spec.height metre
    this.pxPerM = (SOLE - TOP) / this.spec.height;
    this.cardW = CW / this.pxPerM;
    this.cardH = CH / this.pxPerM;

    const geo = new THREE.PlaneGeometry(this.cardW, this.cardH);
    geo.translate(0, (SOLE - CH / 2) / this.pxPerM, 0);

    this.mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: true,
      side: THREE.DoubleSide
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.rotation.order = 'YXZ';
    this.mesh.layers.set(1);

    // Gorunmez golge karti (layer 0 -> gercek golge duser)
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      alphaTest: 0.5,
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.shadowMesh = new THREE.Mesh(geo, this.shadowMat);
    this.shadowMesh.rotation.order = 'YXZ';
    this.shadowMesh.layers.set(0);
    this.shadowMesh.castShadow = true;

    // Ayak altinda yumusak leke
    const blobC = document.createElement('canvas');
    blobC.width = 128;
    blobC.height = 128;
    const bg = blobC.getContext('2d');
    const gr = bg.createRadialGradient(64, 64, 6, 64, 64, 60);
    gr.addColorStop(0, 'rgba(20,14,34,0.36)');
    gr.addColorStop(1, 'rgba(20,14,34,0)');
    bg.fillStyle = gr;
    bg.fillRect(0, 0, 128, 128);
    const blobTex = new THREE.CanvasTexture(blobC);
    this.footBlob = new THREE.Mesh(
      new THREE.PlaneGeometry(this.spec.height * 0.42, this.spec.height * 0.24),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })
    );
    this.footBlob.rotation.x = -Math.PI / 2;
    this.footBlob.position.y = 0.012;
    this.footBlob.layers.set(0);

    this.group = new THREE.Group();
    this.group.add(this.mesh, this.shadowMesh, this.footBlob);
    scene.add(this.group);

    this._lastKey = null;
    this._lastParams = {};
  }

  setPos(x, y, z) {
    this.group.position.set(x, y, z);
    return this;
  }

  setTint(rgb) {
    if (Array.isArray(rgb)) this.mat.color.setRGB(rgb[0], rgb[1], rgb[2]);
    else this.mat.color.set(rgb);
    return this;
  }

  faceCamera(camPos) {
    this.group.updateWorldMatrix(true, false);
    const wp = new THREE.Vector3();
    this.group.getWorldPosition(wp);
    const dx = camPos.x - wp.x;
    const dz = camPos.z - wp.z;
    const dy = camPos.y - (wp.y + this.spec.height * 0.55);
    const horiz = Math.max(0.001, Math.hypot(dx, dz));
    this.mesh.rotation.y = Math.atan2(dx, dz);
    this.mesh.rotation.x = -Math.atan2(dy, horiz) * 0.7;
  }

  castFrom(lightPosOrDir, isDir = false) {
    if (isDir) {
      this.shadowMesh.rotation.y = Math.atan2(lightPosOrDir.x, lightPosOrDir.z);
    } else {
      this.group.updateWorldMatrix(true, false);
      const wp = new THREE.Vector3();
      this.group.getWorldPosition(wp);
      const dx = lightPosOrDir.x - wp.x;
      const dz = lightPosOrDir.z - wp.z;
      this.shadowMesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  toWorld(dx, dy, zOff = 0.04) {
    // Design koordinati (0..CW, 0..CH) -> dunya koordinati
    const lx = (dx - CW / 2) / this.pxPerM;
    const ly = (SOLE - dy) / this.pxPerM;
    const v = new THREE.Vector3(lx, ly, zOff);
    this.mesh.updateWorldMatrix(true, false);
    return v.applyMatrix4(this.mesh.matrixWorld);
  }

  shoulderWorld(side = 1) {
    const cx = CW / 2 + side * 86;
    const cy = TOP + 340;
    return this.toWorld(cx, cy, 0.05);
  }

  draw(p = {}) {
    const params = {
      mouth: 0,
      blink: 0,
      expr: 'neutral',
      look: 0,
      lookY: 0,
      gazeX: 0,
      gazeY: 0,
      lid: null,
      brow: 0,
      lean: 0,
      bob: 0,
      tilt: 0,
      walkPhase: 0,
      squash: 1,
      hop: 0,
      armL: [-18, 65],
      armR: [18, 65],
      propL: null,
      propR: null,
      noArmL: false,
      noArmR: false,
      flip: false,
      sweat: false,
      soot: 0,
      laughMarks: false,
      lit: 1,
      shade: '#d6d1f2',
      rim: null,
      ...p
    };

    const key = quantKey(params);
    if (key === this._lastKey) return;
    this._lastKey = key;
    this._lastParams = params;

    const sq = Math.max(0.82, Math.min(1.22, params.squash || 1));
    const sx = 1 / Math.sqrt(sq);
    const hopY = -(params.hop || 0) * 58;
    const walkBob = params.walkPhase ? -Math.abs(Math.sin(params.walkPhase)) * 14 : 0;

    const g = this.ctx;
    g.clearRect(0, 0, CW, CH);
    g.save();
    g.translate(CW / 2, SOLE + hopY);
    if (params.flip) g.scale(-1, 1);
    g.scale(sx, sq);
    g.rotate((params.lean * Math.PI) / 180);
    g.translate(-CW / 2, -SOLE + params.bob + walkBob);

    const cx = CW / 2;
    const headW = this.spec.headW * this.var.r;
    const headH = this.spec.headH * this.var.r;
    const headCy = TOP + headH * 0.56;
    const bodyTop = headCy + headH * 0.44;
    const bodyW = headW * 0.67;
    const bodyH = SOLE - bodyTop - 64;
    const lit = params.lit >= 0 ? 1 : -1;

    // Bacaklar (walkPhase ile gercek yurume adimi destekli)
    g.strokeStyle = PLUM;
    g.lineWidth = LIMB * RES;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const stride = params.walkPhase ? Math.sin(params.walkPhase + (s > 0 ? Math.PI : 0)) : 0;
      const lift = params.walkPhase ? Math.max(0, Math.cos(params.walkPhase + (s > 0 ? Math.PI : 0))) * 16 : 0;
      const footX = cx + s * bodyW * 0.27 + stride * 28;
      const footY = SOLE - 8 - lift;
      g.beginPath();
      g.moveTo(cx + s * bodyW * 0.24, bodyTop + bodyH - 8);
      g.lineTo(footX, footY);
      g.lineTo(footX + s * 22, footY + 4);
      g.stroke();
    }

    // Govde (koyu alt kontur + kaftan/robe + kusak)
    const bodyPath = new Path2D();
    bodyPath.moveTo(cx - bodyW * 0.42, bodyTop);
    bodyPath.quadraticCurveTo(cx - bodyW * 0.62, bodyTop + bodyH * 0.55, cx - bodyW * 0.56, bodyTop + bodyH);
    bodyPath.lineTo(cx + bodyW * 0.56, bodyTop + bodyH);
    bodyPath.quadraticCurveTo(cx + bodyW * 0.62, bodyTop + bodyH * 0.55, cx + bodyW * 0.42, bodyTop);
    bodyPath.closePath();

    // Alt kalin murdum golge konturu
    g.save();
    g.translate(-lit * HEAVY * 0.55, HEAVY * 0.83);
    g.fillStyle = PLUM;
    g.fill(bodyPath);
    g.restore();

    g.fillStyle = this.spec.robe;
    g.fill(bodyPath);
    // Govde golge yarisi
    g.save();
    g.clip(bodyPath);
    g.fillStyle = 'rgba(24,18,46,0.22)';
    g.fillRect(lit > 0 ? cx - bodyW : cx, bodyTop - 10, bodyW, bodyH + 20);
    // Kusak + yaka/kiyafet detayi
    if (this.spec.collar === 'suit' || this.spec.collar === 'labcoat') {
      // Takim elbise / onluk V yaka + kravat
      g.fillStyle = '#f2f0f7';
      g.beginPath();
      g.moveTo(cx - 28, bodyTop);
      g.lineTo(cx, bodyTop + 72);
      g.lineTo(cx + 28, bodyTop);
      g.closePath();
      g.fill();
      g.strokeStyle = PLUM;
      g.lineWidth = 5;
      g.stroke();
      g.fillStyle = this.spec.sash;
      g.beginPath();
      g.moveTo(cx - 9, bodyTop + 14);
      g.lineTo(cx + 9, bodyTop + 14);
      g.lineTo(cx + 6, bodyTop + 128);
      g.lineTo(cx, bodyTop + 144);
      g.lineTo(cx - 6, bodyTop + 128);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (this.spec.collar === 'toga') {
      g.fillStyle = this.spec.sash;
      g.beginPath();
      g.moveTo(cx - bodyW * 0.55, bodyTop + 16);
      g.lineTo(cx + bodyW * 0.55, bodyTop + bodyH * 0.62);
      g.lineTo(cx + bodyW * 0.55, bodyTop + bodyH * 0.78);
      g.lineTo(cx - bodyW * 0.55, bodyTop + 52);
      g.closePath();
      g.fill();
    } else {
      g.fillStyle = this.spec.sash;
      g.fillRect(cx - bodyW, bodyTop + bodyH * 0.46, bodyW * 2, 34);
      g.strokeStyle = PLUM;
      g.lineWidth = THIN * 0.8;
      g.strokeRect(cx - bodyW, bodyTop + bodyH * 0.46, bodyW * 2, 34);
    }
    g.restore();

    g.strokeStyle = PLUM;
    g.lineWidth = THIN * RES;
    g.stroke(bodyPath);

    // 2D Kollar (3D Arm3D kullanilmiyorsa)
    const drawArm = (side, angs, prop) => {
      const sx = cx + side * bodyW * 0.45;
      const sy = bodyTop + 34;
      const a1 = ((angs[0] || 0) * Math.PI) / 180;
      const a2 = ((angs[1] || 60) * Math.PI) / 180;
      const len1 = 86;
      const len2 = 82;
      const ex = sx + Math.sin(a1) * len1 * side + side * 24;
      const ey = sy + Math.cos(a1) * len1;
      const hx = ex + Math.sin(a2) * len2 * side;
      const hy = ey + Math.cos(a2) * len2;

      g.strokeStyle = PLUM;
      g.lineWidth = LIMB * RES;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(ex, ey, hx, hy);
      g.stroke();

      if (prop === 'scroll') {
        g.save();
        g.translate(hx, hy);
        g.rotate(-0.4 * side);
        g.fillStyle = '#efe3c6';
        g.strokeStyle = PLUM;
        g.lineWidth = OUT * 0.7;
        g.fillRect(-16, -42, 32, 84);
        g.strokeRect(-16, -42, 32, 84);
        g.restore();
      } else if (prop === 'egg') {
        g.save();
        g.translate(hx, hy - 14);
        g.fillStyle = '#faf3e4';
        g.strokeStyle = PLUM;
        g.lineWidth = OUT * 0.7;
        g.beginPath();
        g.ellipse(0, 0, 22, 28, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
      } else if (prop === 'lantern') {
        g.save();
        g.translate(hx, hy + 24);
        g.strokeStyle = PLUM;
        g.lineWidth = OUT * 0.65;
        g.fillStyle = '#ffd166';
        g.beginPath();
        g.roundRect(-18, -20, 36, 46, 8);
        g.fill();
        g.stroke();
        g.fillStyle = '#4a3d52';
        g.fillRect(-22, -28, 44, 10);
        g.strokeRect(-22, -28, 44, 10);
        g.restore();
      } else if (prop === 'magnifier') {
        g.save();
        g.translate(hx + side * 12, hy - 22);
        g.rotate(side * 0.35);
        g.strokeStyle = PLUM;
        g.lineWidth = OUT * 0.75;
        g.beginPath();
        g.moveTo(0, 18);
        g.lineTo(0, 52);
        g.stroke();
        g.fillStyle = 'rgba(166, 222, 255, 0.72)';
        g.beginPath();
        g.arc(0, 0, 22, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
      } else if (prop === 'flask') {
        g.save();
        g.translate(hx, hy - 18);
        g.strokeStyle = PLUM;
        g.lineWidth = OUT * 0.65;
        g.fillStyle = '#6fe3c1';
        g.beginPath();
        g.moveTo(-10, -28);
        g.lineTo(10, -28);
        g.lineTo(24, 18);
        g.lineTo(-24, 18);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      } else if (prop === 'compass') {
        g.save();
        g.translate(hx, hy - 14);
        g.strokeStyle = PLUM;
        g.lineWidth = OUT * 0.65;
        g.fillStyle = '#e5be62';
        g.beginPath();
        g.arc(0, 0, 24, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#c83e3b';
        g.beginPath();
        g.moveTo(0, -16);
        g.lineTo(6, 0);
        g.lineTo(0, 16);
        g.lineTo(-6, 0);
        g.closePath();
        g.fill();
        g.restore();
      } else if (prop === 'sword') {
        g.save();
        g.translate(hx, hy - 10);
        g.rotate(side * 0.32);
        g.strokeStyle = PLUM;
        g.lineWidth = OUT * 0.6;
        g.fillStyle = '#d4dde8';
        g.beginPath();
        g.moveTo(-7, 0);
        g.lineTo(7, 0);
        g.lineTo(3, -86);
        g.lineTo(0, -98);
        g.lineTo(-3, -86);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = '#d6a442';
        g.fillRect(-18, -4, 36, 10);
        g.strokeRect(-18, -4, 36, 10);
        g.restore();
      }
    };

    if (!params.noArmL) drawArm(-1, params.armL, params.propL);
    if (!params.noArmR) drawArm(1, params.armR, params.propR);

    // Kafa grubu (tilt destekli)
    g.save();
    g.translate(cx, headCy);
    g.rotate((params.tilt * Math.PI) / 180);

    const hPath = eggPath(0, 0, headW, headH, {
      ...this.var,
      look: params.look
    });

    // Kafa alt/golge yanda kalin murdum kontur
    g.save();
    g.translate(-lit * HEAVY * 0.55, HEAVY * 0.83);
    g.fillStyle = PLUM;
    g.fill(hPath);
    g.restore();

    // Kafa dolgusu: golge lavanta + blur beyaz elips (her sahnede beyaz kalir)
    g.save();
    g.clip(hPath);
    g.fillStyle = params.shade || '#d6d1f2';
    g.fillRect(-headW, -headH, headW * 2, headH * 2);
    g.save();
    g.filter = 'blur(15px)';
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(lit * headW * 0.09, -headH * 0.08, headW * 0.51, headH * 0.51, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    if (params.rim && params.rim.a > 0) {
      g.strokeStyle = params.rim.color || '#ffb45a';
      g.globalAlpha = Math.min(0.48, params.rim.a);
      g.lineWidth = 14;
      g.stroke(hPath);
      g.globalAlpha = 1;
    }

    if (params.soot > 0) {
      g.fillStyle = `rgba(38,32,52,${Math.min(0.45, params.soot * 0.45)})`;
      g.beginPath();
      g.arc(headW * 0.14, headH * 0.12, 26, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // Kafa ust ince kontur
    g.strokeStyle = PLUM;
    g.lineWidth = THIN * RES;
    g.stroke(hPath);

    // Sapka (yuzden ONCE cizilir, -0.37h ustunde kalir ki kaslar kaybolmasin)
    this._drawHat(g, headW, headH);

    // Sakal
    if (this.spec.beard && this.spec.beard !== 'none') {
      this._drawBeard(g, headW, headH, params.look);
    }

    // YUZ (bakis yonune kayar)
    const fx = params.look * headW * 0.16;
    const fy = params.lookY * headH * 0.1;
    const ex = EXPRS[params.expr] || EXPRS.neutral;
    const eyeSep = headW * 0.28;
    const lidVal = Math.max(params.blink, params.lid ?? ex.lid);

    for (const side of [-1, 1]) {
      const exX = fx + side * (eyeSep * 0.5);
      const exY = fy - headH * 0.02;
      const rx = headW * 0.066;

      if (params.blink >= 0.85 || ex.eye === 'arc') {
        g.strokeStyle = PLUM;
        g.lineWidth = 7;
        g.lineCap = 'round';
        g.beginPath();
        if (ex.eye === 'arc' && params.blink < 0.85) {
          g.arc(exX, exY + 6, rx * 0.9, Math.PI * 1.15, Math.PI * 1.85);
        } else {
          g.moveTo(exX - rx, exY + 2);
          g.lineTo(exX + rx, exY + 2);
        }
        g.stroke();
      } else if (ex.eye === 'round' || ex.eye === 'oval') {
        const r = headW * (params.expr === 'surprised' ? 0.062 : 0.055);
        g.fillStyle = PLUM;
        g.beginPath();
        g.ellipse(exX + params.gazeX * 5, exY + params.gazeY * 4, r, ex.eye === 'oval' ? r * 1.25 : r, 0, 0, Math.PI * 2);
        g.fill();
      } else {
        // Duz kapak cizgisinden sarkan yarim daire goz
        const ry = Math.max(4, headH * (0.125 - 0.1 * lidVal));
        const tiltA = side * ex.lt;
        g.save();
        g.translate(exX, exY);
        g.rotate(tiltA);
        g.fillStyle = PLUM;
        g.beginPath();
        g.moveTo(-rx, 0);
        g.lineTo(rx, 0);
        g.ellipse(params.gazeX * 3, 0, rx * 0.92, ry, 0, 0, Math.PI);
        g.closePath();
        g.fill();
        g.strokeStyle = PLUM;
        g.lineWidth = 6.5;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-rx * 1.12, 0);
        g.lineTo(rx * 1.12, 0);
        g.stroke();
        g.restore();
      }

      // Kas: gozun ustunde, ortasi kalin uclari ince
      const by = fy + (ex.by + params.brow * -0.05) * headH;
      const bw = headW * 0.11;
      const bt = side * ex.bt;
      g.save();
      g.translate(exX, by);
      g.rotate(bt);
      g.fillStyle = PLUM;
      g.beginPath();
      g.moveTo(-bw, 2);
      g.quadraticCurveTo(0, -10 * ex.bc - 6, bw, 2);
      g.quadraticCurveTo(0, -10 * ex.bc + 5, -bw, 2);
      g.closePath();
      g.fill();
      g.restore();
    }

    // Agiz (gozlerin %20 altinda)
    const my = fy + headH * 0.2;
    const mw = headW * 0.14;
    const open = params.mouth;
    g.strokeStyle = PLUM;
    g.fillStyle = PLUM;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.lineJoin = 'round';

    if (open > 0.15) {
      const mh = 10 + open * 28;
      g.beginPath();
      g.ellipse(fx, my + mh * 0.2, mw * (0.65 + open * 0.25), mh * 0.62, 0, 0, Math.PI * 2);
      g.fill();
      if (open > 0.45) {
        g.fillStyle = '#ffffff';
        g.fillRect(fx - mw * 0.45, my - mh * 0.22, mw * 0.9, 7);
      }
    } else if (ex.mouth === 'smile') {
      g.beginPath();
      g.moveTo(fx - mw, my - 2);
      g.quadraticCurveTo(fx, my + 20, fx + mw, my - 2);
      g.stroke();
    } else if (ex.mouth === 'smirk') {
      g.beginPath();
      g.moveTo(fx - mw * 0.8, my + 4);
      g.quadraticCurveTo(fx + mw * 0.2, my + 6, fx + mw, my - 10);
      g.stroke();
    } else if (ex.mouth === 'frown') {
      g.beginPath();
      g.moveTo(fx - mw * 0.85, my + 10);
      g.quadraticCurveTo(fx, my - 10, fx + mw * 0.85, my + 10);
      g.stroke();
    } else if (ex.mouth === 'o') {
      g.beginPath();
      g.ellipse(fx, my + 4, 14, 18, 0, 0, Math.PI * 2);
      g.fill();
    } else if (ex.mouth === 'wavy') {
      g.beginPath();
      g.moveTo(fx - mw, my + 4);
      g.bezierCurveTo(fx - mw * 0.3, my - 8, fx + mw * 0.3, my + 14, fx + mw, my);
      g.stroke();
    } else if (ex.mouth === 'grin') {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(fx - mw * 1.1, my - 4);
      g.lineTo(fx + mw * 1.1, my - 4);
      g.quadraticCurveTo(fx, my + 32, fx - mw * 1.1, my - 4);
      g.closePath();
      g.fill();
      g.stroke();
    } else {
      g.beginPath();
      g.moveTo(fx - mw * 0.7, my);
      g.lineTo(fx + mw * 0.7, my);
      g.stroke();
    }

    if (params.sweat) {
      g.fillStyle = '#89c4ff';
      g.strokeStyle = PLUM;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(headW * 0.36, -headH * 0.16);
      g.quadraticCurveTo(headW * 0.44, -headH * 0.02, headW * 0.36, headH * 0.02);
      g.quadraticCurveTo(headW * 0.28, -headH * 0.02, headW * 0.36, -headH * 0.16);
      g.fill();
      g.stroke();
    }

    g.restore();
    g.restore();
    this.tex.needsUpdate = true;
  }

  _drawHat(g, w, h) {
    const hat = this.spec.hat;
    if (!hat || hat === 'none') return;
    g.save();
    g.strokeStyle = PLUM;
    g.lineWidth = OUT * 0.9;
    g.fillStyle = this.spec.hatColor || '#f0e8da';
    if (hat === 'turban' || hat === 'kavuk') {
      const yBase = -h * 0.39;
      g.beginPath();
      g.ellipse(0, yBase - 34, w * 0.56, h * 0.26, 0, Math.PI, Math.PI * 2);
      g.quadraticCurveTo(w * 0.54, yBase + 6, 0, yBase + 4);
      g.quadraticCurveTo(-w * 0.54, yBase + 6, -w * 0.56, yBase - 34);
      g.closePath();
      g.fill();
      g.stroke();
      // Kavuk kat cizgileri
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-w * 0.35, yBase - 14);
      g.quadraticCurveTo(0, yBase - 46, w * 0.38, yBase - 16);
      g.stroke();
    } else if (hat === 'fez') {
      const yBase = -h * 0.39;
      g.fillStyle = this.spec.hatColor || '#a82936';
      g.beginPath();
      g.moveTo(-w * 0.36, yBase);
      g.lineTo(-w * 0.26, yBase - 78);
      g.lineTo(w * 0.26, yBase - 78);
      g.lineTo(w * 0.36, yBase);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (hat === 'cap' || hat === 'beret') {
      const yBase = -h * 0.4;
      g.beginPath();
      g.ellipse(0, yBase - 14, w * 0.48, h * 0.16, 0, Math.PI, Math.PI * 2);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (hat === 'crown') {
      const yBase = -h * 0.41;
      g.fillStyle = this.spec.hatColor || '#e6be52';
      g.beginPath();
      g.moveTo(-w * 0.34, yBase);
      g.lineTo(-w * 0.38, yBase - 58);
      g.lineTo(-w * 0.14, yBase - 30);
      g.lineTo(0, yBase - 68);
      g.lineTo(w * 0.14, yBase - 30);
      g.lineTo(w * 0.38, yBase - 58);
      g.lineTo(w * 0.34, yBase);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (hat === 'laurel') {
      const yBase = -h * 0.4;
      g.strokeStyle = this.spec.hatColor || '#c9a444';
      g.lineWidth = 10;
      g.beginPath();
      g.arc(0, yBase + 20, w * 0.44, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    } else if (hat === 'helmet' || hat === 'fur_cap' || hat === 'brim_hat') {
      const yBase = -h * 0.4;
      g.beginPath();
      g.arc(0, yBase, w * 0.46, Math.PI, Math.PI * 2);
      g.closePath();
      g.fill();
      g.stroke();
      if (hat === 'brim_hat') {
        g.beginPath();
        g.ellipse(0, yBase, w * 0.62, 12, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
    g.restore();
  }

  _drawBeard(g, w, h, look) {
    const fx = look * w * 0.14;
    g.save();
    g.fillStyle = this.spec.beardColor || '#d8d4e0';
    g.strokeStyle = PLUM;
    g.lineWidth = OUT * 0.7;
    if (this.spec.beard === 'long' || this.spec.beard === 'short') {
      const len = this.spec.beard === 'long' ? h * 0.42 : h * 0.22;
      g.beginPath();
      g.moveTo(fx - w * 0.28, h * 0.24);
      g.quadraticCurveTo(fx, h * 0.42 + len, fx + w * 0.28, h * 0.24);
      g.quadraticCurveTo(fx, h * 0.32, fx - w * 0.28, h * 0.24);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();
  }
}

export class Arm3D {
  constructor(scene, toon) {
    this.toon = toon;
    this.radius = ((LIMB * 0.5) / toon.pxPerM) * RES;
    this.mat = new THREE.MeshBasicMaterial({ color: PLUM });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.layers.set(1);
    scene.add(this.mesh);
  }

  set(side, targetWorld, { sag = 0.06, tint = null } = {}) {
    const start = this.toon.shoulderWorld(side);
    const end = targetWorld instanceof THREE.Vector3
      ? targetWorld.clone()
      : new THREE.Vector3(targetWorld[0], targetWorld[1], targetWorld[2]);
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const geo = new THREE.TubeGeometry(curve, 14, this.radius, 8, false);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
    if (tint) this.mat.color.set(tint);
    return this;
  }

  set visible(v) {
    this.mesh.visible = v;
  }
}
