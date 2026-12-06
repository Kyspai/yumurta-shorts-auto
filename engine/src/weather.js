import * as THREE from 'three';

/**
 * Deterministik 3B Atmosfer & Hava Durumu Motoru (Puppeteer frame-by-frame uyumlu).
 * Modlar: 'sea_mist' | 'rain' | 'snow' | 'sand' | 'embers' | 'dust_motes'
 */
export class WeatherSystem {
  constructor(scene, { mode = 'dust_motes', count = 220, H = 1920, origin = [0, 0, 0], radius = 8 } = {}) {
    this.mode = mode;
    this.count = count;
    this.origin = origin;
    this.radius = radius;

    this.positions = new Float32Array(count * 3);
    this.sizes = new Float32Array(count);
    this.alphas = new Float32Array(count);
    this.seeds = new Float32Array(count * 4);

    let s = mode.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 1337);
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      this.seeds[i * 4 + 0] = rnd(); // x phase
      this.seeds[i * 4 + 1] = rnd(); // y phase
      this.seeds[i * 4 + 2] = rnd(); // z phase
      this.seeds[i * 4 + 3] = 0.5 + rnd() * 0.9; // speed / size var
    }

    const PALETTE = {
      sea_mist:   { color: '#c8e4ff', additive: true,  streak: 0.0 },
      rain:       { color: '#b4d6ff', additive: false, streak: 1.0 },
      snow:       { color: '#f2f7ff', additive: false, streak: 0.0 },
      sand:       { color: '#e6c28b', additive: false, streak: 0.35 },
      embers:     { color: '#ffae4a', additive: true,  streak: 0.0 },
      dust_motes: { color: '#ffe8b8', additive: true,  streak: 0.0 }
    };
    const cfg = PALETTE[mode] || PALETTE.dust_motes;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(cfg.color) },
        uH: { value: H },
        uStreak: { value: cfg.streak }
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        varying float vAlpha;
        uniform float uH;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.25, -mv.z);
          float nearFade = smoothstep(0.6, 1.6, dist);
          vAlpha = aAlpha * nearFade;
          gl_PointSize = clamp((aSize * uH * 0.36) / dist, 1.5, 42.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uStreak;
        varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          if (uStreak > 0.5) {
            p.x *= 3.8;
          } else if (uStreak > 0.1) {
            p.y *= 2.4;
          }
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float soft = pow(clamp(1.0 - r * r, 0.0, 1.0), 1.4);
          gl_FragColor = vec4(uColor, vAlpha * soft);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.layers.set(1);
    scene.add(this.points);
  }

  update(t, intensity = 1.0) {
    const [ox, oy, oz] = this.origin;
    const R = this.radius;

    for (let i = 0; i < this.count; i++) {
      const sx = this.seeds[i * 4 + 0];
      const sy = this.seeds[i * 4 + 1];
      const sz = this.seeds[i * 4 + 2];
      const sv = this.seeds[i * 4 + 3];

      let x = ox + (sx - 0.5) * R * 2;
      let y = oy + sy * 5.2;
      let z = oz + (sz - 0.5) * R * 1.4;
      let size = 0.09 * sv;
      let alpha = 0.35 * intensity;

      if (this.mode === 'rain') {
        const u = ((sy - t * (1.85 * sv)) % 1 + 1) % 1;
        y = oy + u * 6.2;
        x += (1 - u) * 0.85;
        size = 0.16 * sv;
        alpha = 0.42 * intensity * Math.sin(Math.PI * u);
      } else if (this.mode === 'snow') {
        const u = ((sy - t * (0.24 * sv)) % 1 + 1) % 1;
        y = oy + u * 5.6;
        x += Math.sin(t * 1.4 + sx * 12) * 0.55;
        z += Math.cos(t * 1.1 + sz * 10) * 0.35;
        size = 0.11 * sv;
        alpha = 0.55 * intensity * Math.sin(Math.PI * u);
      } else if (this.mode === 'sand') {
        const u = ((sx + t * (0.65 * sv)) % 1 + 1) % 1;
        x = ox + (u - 0.5) * R * 2.2;
        y = oy + 0.3 + sy * 3.8 + Math.sin(t * 2.5 + sy * 9) * 0.25;
        size = 0.13 * sv;
        alpha = 0.38 * intensity * Math.sin(Math.PI * u);
      } else if (this.mode === 'embers') {
        const u = ((sy + t * (0.32 * sv)) % 1 + 1) % 1;
        y = oy + 0.3 + u * 5.0;
        x += Math.sin(t * 2.6 + sx * 16) * 0.45;
        z += Math.cos(t * 2.1 + sz * 14) * 0.35;
        size = 0.085 * sv * (1 - u * 0.45);
        alpha = 0.65 * intensity * Math.sin(Math.PI * u);
      } else if (this.mode === 'sea_mist') {
        const u = ((sx + t * (0.18 * sv)) % 1 + 1) % 1;
        x = ox + (u - 0.5) * R * 2.1;
        y = oy + 0.5 + sy * 4.2 + Math.sin(t * 1.3 + sx * 11) * 0.28;
        size = 0.12 * sv;
        alpha = 0.28 * intensity * Math.sin(Math.PI * u);
      } else {
        // dust_motes
        x += Math.sin(t * 0.65 + sx * 14) * 0.4;
        y = oy + 0.5 + ((sy + t * 0.05 * sv) % 1) * 4.6;
        z += Math.cos(t * 0.55 + sz * 14) * 0.3;
        size = 0.075 * sv;
        alpha = (0.18 + 0.16 * Math.sin(t * 2.2 + i)) * intensity;
      }

      this.positions[i * 3 + 0] = x;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = z;
      this.sizes[i] = size;
      this.alphas[i] = Math.max(0, alpha);
    }

    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aSize.needsUpdate = true;
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
  }
}

export function weatherForScene(sceneType) {
  const MAP = {
    harbor_outdoor:   'sea_mist',
    ship_cabin:       'sea_mist',
    ancient_workshop: 'embers',
    medieval_castle:  'rain',
    desert_caravan:   'sand',
    ottoman_dome:     'dust_motes',
    modern_lab:       'dust_motes',
    astronomy_tower:  'snow'
  };
  return MAP[sceneType] || 'dust_motes';
}
