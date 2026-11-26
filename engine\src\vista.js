import * as THREE from 'three';

export function holedWall(w, h, hole, mat, { tileW = 3, tileH = 3 } = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(w / 2, h);
  shape.lineTo(-w / 2, h);
  shape.closePath();

  if (hole) {
    const [x0, y0, x1, y1] = hole;
    const hPath = new THREE.Path();
    hPath.moveTo(x0, y0);
    hPath.lineTo(x1, y0);
    hPath.lineTo(x1, y1);
    hPath.lineTo(x0, y1);
    hPath.closePath();
    shape.holes.push(hPath);
  }

  const geo = new THREE.ShapeGeometry(shape);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) + w / 2) / tileW, uv.getY(i) / tileH);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData.noShadow = true;
  return mesh;
}

export function nightCityTex(w = 1024, h = 512) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1c1d42');
  sky.addColorStop(0.55, '#2b3268');
  sky.addColorStop(1, '#3b417a');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  // Ay ve yildizlar
  g.fillStyle = '#e7ecff';
  g.beginPath();
  g.arc(w * 0.72, h * 0.22, 26, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 65; i++) {
    const sx = ((i * 197) % w);
    const sy = ((i * 73) % (h * 0.55));
    g.fillStyle = 'rgba(220,232,255,0.75)';
    g.fillRect(sx, sy, 2.5, 2.5);
  }

  // Ufuk 4.6 derece yukarida: siluet kubbeler ve minareler
  const horizon = h * 0.64;
  g.fillStyle = '#1d1c3a';
  g.fillRect(0, horizon, w, h - horizon);
  for (let x = 30; x < w; x += 140) {
    g.beginPath();
    g.arc(x + 45, horizon, 42, Math.PI, Math.PI * 2);
    g.fill();
    g.fillRect(x + 98, horizon - 78, 9, 78);
    // Sicak minik pencere isiklari
    g.fillStyle = '#ffcb74';
    g.fillRect(x + 28, horizon + 18, 6, 8);
    g.fillRect(x + 56, horizon + 26, 6, 8);
    g.fillStyle = '#1d1c3a';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function dayGardenTex(w = 1024, h = 512) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#5a94d8');
  sky.addColorStop(0.6, '#9fc7ee');
  sky.addColorStop(1, '#dce9f2');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  // Bulutlar
  g.fillStyle = 'rgba(255,252,244,0.85)';
  for (let i = 0; i < 6; i++) {
    const cx = 110 + i * 170;
    const cy = 90 + (i % 2) * 35;
    g.beginPath();
    g.ellipse(cx, cy, 70, 24, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Servi ve bahce tepeleri
  const horizon = h * 0.62;
  g.fillStyle = '#3f7254';
  g.fillRect(0, horizon, w, h - horizon);
  g.fillStyle = '#2d5a42';
  for (let x = 40; x < w; x += 95) {
    g.beginPath();
    g.ellipse(x, horizon - 38, 16, 56, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function vistaMat(tex, { gain = 1.0 } = {}) {
  return new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(gain, gain, gain)
  });
}
