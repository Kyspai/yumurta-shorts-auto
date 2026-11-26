import * as THREE from 'three';

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function rng(seed = 1) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function scaleHex(hex, k) {
  const [r, g, b] = hexToRgb(hex);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

export function D(canvas, { rep = [1, 1], wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(rep[0], rep[1]);
  tex.needsUpdate = true;
  return tex;
}

export function flat(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

export function painted(tex, opts = {}) {
  return new THREE.MeshLambertMaterial({ map: tex, ...opts });
}

export function stoneTex(base = '#5a5f82', { size = 1024, rows = 8, cols = 4, seed = 7 } = {}) {
  const [c, g] = mkCanvas(size, size);
  const R = rng(seed);
  g.fillStyle = scaleHex(base, 0.42);
  g.fillRect(0, 0, size, size);
  const rh = size / rows;
  const cw = size / cols;
  const gap = Math.max(3, Math.round(size * 0.006));

  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? cw * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = r * rh;
      const shade = 0.9 + R() * 0.2;
      g.fillStyle = scaleHex(base, shade);
      g.fillRect(x + gap, y + gap, cw - gap * 2, rh - gap * 2);
      // Acik ust/sol kenar, koyu alt/sag kenar
      g.fillStyle = scaleHex(base, shade * 1.14);
      g.fillRect(x + gap, y + gap, cw - gap * 2, gap * 1.1);
      g.fillRect(x + gap, y + gap, gap * 1.1, rh - gap * 2);
      g.fillStyle = scaleHex(base, shade * 0.8);
      g.fillRect(x + gap, y + rh - gap * 2.1, cw - gap * 2, gap * 1.1);
    }
  }
  return c;
}

export function wallTex(base = '#6b6f96', { size = 1024, rows = 10, cols = 5, seed = 11 } = {}) {
  return stoneTex(base, { size, rows, cols, seed });
}

export function woodTex(base = '#7a523e', { size = 1024, planks = 8, seed = 19 } = {}) {
  const [c, g] = mkCanvas(size, size);
  const R = rng(seed);
  g.fillStyle = scaleHex(base, 0.36);
  g.fillRect(0, 0, size, size);
  const pw = size / planks;
  const gap = Math.max(3, Math.round(size * 0.005));

  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const k = 0.9 + R() * 0.2;
    g.fillStyle = scaleHex(base, k);
    g.fillRect(x + gap, 0, pw - gap * 2, size);
    g.strokeStyle = scaleHex(base, k * 0.72);
    g.lineWidth = 2;
    for (let d = 0; d < 6; d++) {
      const gx = x + gap + (pw - gap * 2) * (0.12 + 0.76 * R());
      g.beginPath();
      g.moveTo(gx, 0);
      g.bezierCurveTo(gx + (R() - 0.5) * 14, size * 0.33, gx + (R() - 0.5) * 14, size * 0.66, gx, size);
      g.stroke();
    }
    g.fillStyle = scaleHex(base, k * 1.12);
    g.fillRect(x + gap, 0, gap, size);
  }
  return c;
}

export function carpetTex({ size = 1024, bg = '#8b293c', accent = '#d9a44e', navy = '#2c2f58' } = {}) {
  const [c, g] = mkCanvas(size, size);
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  const pad = size * 0.07;
  g.strokeStyle = accent;
  g.lineWidth = size * 0.024;
  g.strokeRect(pad, pad, size - pad * 2, size - pad * 2);
  g.strokeStyle = navy;
  g.lineWidth = size * 0.012;
  g.strokeRect(pad * 1.5, pad * 1.5, size - pad * 3, size - pad * 3);

  const step = size / 4;
  for (let y = step * 0.5; y < size; y += step) {
    for (let x = step * 0.5; x < size; x += step) {
      g.save();
      g.translate(x, y);
      g.fillStyle = navy;
      g.beginPath();
      g.moveTo(0, -step * 0.32);
      g.lineTo(step * 0.24, 0);
      g.lineTo(0, step * 0.32);
      g.lineTo(-step * 0.24, 0);
      g.closePath();
      g.fill();
      g.strokeStyle = accent;
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = accent;
      g.beginPath();
      g.arc(0, 0, step * 0.07, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  return c;
}

export function ciniTex({ size = 512, bg = '#d8e4f2', blue = '#2a5a9e', turq = '#3b96a8', red = '#b43c44' } = {}) {
  const [c, g] = mkCanvas(size, size);
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  const step = size / 4;
  g.strokeStyle = scaleHex(blue, 0.55);
  g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    g.beginPath();
    g.moveTo(i * step, 0);
    g.lineTo(i * step, size);
    g.moveTo(0, i * step);
    g.lineTo(size, i * step);
    g.stroke();
  }
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const cx = (col + 0.5) * step;
      const cy = (r + 0.5) * step;
      g.fillStyle = blue;
      g.beginPath();
      g.moveTo(cx, cy - step * 0.34);
      g.lineTo(cx + step * 0.34, cy);
      g.lineTo(cx, cy + step * 0.34);
      g.lineTo(cx - step * 0.34, cy);
      g.closePath();
      g.fill();
      g.fillStyle = turq;
      g.beginPath();
      g.arc(cx, cy, step * 0.17, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = red;
      g.beginPath();
      g.arc(cx, cy, step * 0.08, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

export function frizTex({ w = 1024, h = 256, bg = '#313660', gold = '#d8aa58', line = '#8290c8' } = {}) {
  const [c, g] = mkCanvas(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = gold;
  g.fillRect(0, 14, w, 12);
  g.fillRect(0, h - 26, w, 12);
  g.strokeStyle = line;
  g.lineWidth = 5;
  for (let x = 0; x < w; x += 128) {
    g.strokeRect(x + 20, 44, 88, h - 88);
    g.beginPath();
    g.arc(x + 64, h / 2, 26, 0, Math.PI * 2);
    g.stroke();
  }
  return c;
}

export function domeTex({ w = 2048, h = 1024, base = '#5d638c', gold = '#d4a656', arch = '#34385c' } = {}) {
  const [c, g] = mkCanvas(w, h);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  // Tepe madalyonu
  g.fillStyle = arch;
  g.fillRect(0, 0, w, h * 0.16);
  g.strokeStyle = gold;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(0, h * 0.16);
  g.lineTo(w, h * 0.16);
  g.stroke();
  // Kaburgalar ve 28 pencere
  const n = 28;
  const sw = w / n;
  for (let i = 0; i < n; i++) {
    const x = i * sw;
    g.strokeStyle = scaleHex(base, 0.55);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x, h * 0.16);
    g.lineTo(x, h);
    g.stroke();
    // Pencere
    g.fillStyle = '#25294a';
    g.fillRect(x + sw * 0.24, h * 0.72, sw * 0.52, h * 0.22);
    g.strokeStyle = gold;
    g.lineWidth = 3;
    g.strokeRect(x + sw * 0.24, h * 0.72, sw * 0.52, h * 0.22);
  }
  return c;
}

export function sootTex({ size = 1024, base = '#46435e', seed = 23 } = {}) {
  const [c, g] = mkCanvas(size, size);
  const R = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 180; i++) {
    const x = R() * size;
    const y = R() * size;
    const rad = 24 + R() * 90;
    const gr = g.createRadialGradient(x, y, 2, x, y, rad);
    gr.addColorStop(0, 'rgba(30,24,42,0.22)');
    gr.addColorStop(1, 'rgba(30,24,42,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

export function roundelTex({ size = 512, bg = '#273156', gold = '#e3b55a' } = {}) {
  const [c, g] = mkCanvas(size, size);
  const r = size * 0.46;
  g.clearRect(0, 0, size, size);
  g.fillStyle = bg;
  g.beginPath();
  g.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = gold;
  g.lineWidth = size * 0.04;
  g.stroke();
  g.lineWidth = size * 0.02;
  g.beginPath();
  g.arc(size / 2, size / 2, r * 0.78, 0, Math.PI * 2);
  g.stroke();
  return c;
}
