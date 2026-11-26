import * as THREE from 'three';
import { HDR } from './fx.js';

function haloTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 2, 128, 128, 126);
  gr.addColorStop(0.0, 'rgba(255,220,150,0.28)');
  gr.addColorStop(0.2, 'rgba(255,210,130,0.34)');
  gr.addColorStop(0.285, 'rgba(255,214,135,1.0)');
  gr.addColorStop(0.45, 'rgba(255,190,105,0.5)');
  gr.addColorStop(0.64, 'rgba(255,165,80,0.14)');
  gr.addColorStop(1.0, 'rgba(255,150,65,0.0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let _haloTex = null;

export function kandil({ chain = 0.4, s = 1, light = 5, range = 7, decay = 1.6, halo = 0.65 } = {}) {
  const group = new THREE.Group();

  // Zincir
  const chainMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012 * s, 0.012 * s, chain, 8),
    new THREE.MeshLambertMaterial({ color: '#8d7352' })
  );
  chainMesh.position.y = -chain * 0.5;
  group.add(chainMesh);

  // Pirinc baslik
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.11 * s, 0.09 * s, 12),
    new THREE.MeshLambertMaterial({ color: '#c4964c' })
  );
  cap.position.y = -chain - 0.04 * s;
  group.add(cap);

  // Cam govde (HDR > 1 -> bloom yapar)
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * s, 0.075 * s, 0.22 * s, 16),
    new THREE.MeshBasicMaterial({ color: HDR(1.25, 1.2, 1.1) })
  );
  glass.position.y = -chain - 0.19 * s;
  group.add(glass);

  // Alev + cekirdek (HDR)
  const flameY = -chain - 0.19 * s;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.042 * s, 0.11 * s, 10),
    new THREE.MeshBasicMaterial({ color: HDR(3.4, 2.1, 0.62) })
  );
  flame.position.y = flameY;
  flame.layers.set(1);
  group.add(flame);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.024 * s, 8, 8),
    new THREE.MeshBasicMaterial({ color: HDR(4.2, 3.7, 2.4) })
  );
  core.position.y = flameY - 0.012 * s;
  core.layers.set(1);
  group.add(core);

  // Nokta isik (sicak havuz)
  const pt = new THREE.PointLight('#ffca7c', light, range, decay);
  pt.position.y = flameY;
  group.add(pt);

  // Hale sprite
  if (!_haloTex) _haloTex = haloTex();
  const haloMat = new THREE.SpriteMaterial({
    map: _haloTex,
    transparent: true,
    opacity: halo,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.position.y = flameY;
  haloSprite.scale.set(1.15 * s, 1.15 * s, 1);
  haloSprite.layers.set(1);
  group.add(haloSprite);

  const api = {
    group,
    light: pt,
    haloK: 1,
    flameAt() {
      const v = new THREE.Vector3();
      flame.getWorldPosition(v);
      return v;
    },
    flicker(t) {
      const f = 1 + 0.14 * Math.sin(31 * t) * Math.sin(17 * t) + 0.06 * Math.sin(53 * t);
      flame.scale.set(1, f, 1);
      flame.rotation.z = 0.1 * Math.sin(9.3 * t);
      core.scale.setScalar(0.52 * f);
      pt.intensity = light * (0.92 + 0.08 * f);
      haloMat.opacity = halo * api.haloK * (0.9 + 0.1 * f);
    }
  };
  return api;
}

export function voussoirArch({
  span = 10,
  rise = 3.2,
  stones = 19,
  depth = 0.85,
  thick = 0.65,
  colorA = '#b8323a',
  colorB = '#f1e7d2'
} = {}) {
  const g = new THREE.Group();
  const rx = span * 0.5;
  const ry = rise;
  const matA = new THREE.MeshLambertMaterial({ color: colorA });
  const matB = new THREE.MeshLambertMaterial({ color: colorB });

  for (let i = 0; i < stones; i++) {
    const a0 = (i / stones) * Math.PI;
    const a1 = ((i + 1) / stones) * Math.PI;
    const mid = (a0 + a1) * 0.5;
    const x = Math.cos(mid) * rx;
    const y = Math.sin(mid) * ry;
    const w = (Math.PI * Math.sqrt((rx * rx + ry * ry) / 2)) / stones - 0.04;
    const geo = new THREE.BoxGeometry(w, thick, depth);
    const m = new THREE.Mesh(geo, i % 2 === 0 ? matA : matB);
    m.position.set(x, y, 0);
    m.rotation.z = mid - Math.PI * 0.5;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

export function keySpot(color, intensity, pos, target, angle = 0.5, { near = 6, far = 70 } = {}) {
  const sp = new THREE.SpotLight(color, intensity, 0, angle, 0.35, 0);
  sp.position.set(...pos);
  sp.target.position.set(...target);
  sp.castShadow = true;
  sp.shadow.mapSize.set(2048, 2048);
  sp.shadow.bias = -0.0006;
  sp.shadow.normalBias = 0.03;
  sp.shadow.radius = 3;
  sp.shadow.camera.near = near;
  sp.shadow.camera.far = far;
  return sp;
}

export function shadows(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow) return;
    if (o.material?.isMeshLambertMaterial) o.receiveShadow = true;
    const t = o.geometry?.type || '';
    if (/Box|Cylinder|Extrude|Lathe|Torus|Cone|Sphere/.test(t)) {
      o.castShadow = true;
    }
  });
}
