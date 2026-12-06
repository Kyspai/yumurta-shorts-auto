import * as THREE from 'three';

export function HDR(r, g, b) {
  const c = new THREE.Color();
  c.setRGB(r, g, b, THREE.SRGBColorSpace);
  return c;
}

export class Smoke {
  constructor(scene, { color = '#b9adb8', maxPoints = 6000, H = 1920, additive = false, near = 0 } = {}) {
    this.maxPoints = maxPoints;
    this.wisps = [];
    this.positions = new Float32Array(maxPoints * 3);
    this.sizes = new Float32Array(maxPoints);
    this.alphas = new Float32Array(maxPoints);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uH: { value: H },
        uNear: { value: near }
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        varying float vAlpha;
        uniform float uH;
        uniform float uNear;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.1, -mv.z);
          float nearFade = uNear > 0.0 ? smoothstep(uNear * 0.45, uNear, dist) : 1.0;
          vAlpha = aAlpha * nearFade;
          gl_PointSize = clamp((aSize * uH * 0.45) / dist, 1.0, 260.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float r = length(p) * 2.0;
          if (r > 1.0) discard;
          float soft = pow(clamp(1.0 - r * r, 0.0, 1.0), 1.6);
          gl_FragColor = vec4(uColor, vAlpha * soft);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.layers.set(1);
    scene.add(this.points);
  }

  add(wisp) {
    this.wisps.push({
      n: 60,
      size: 0.45,
      alpha: 0.3,
      speed: 0.22,
      seed: 1,
      on: () => true,
      fade: () => 1,
      ...wisp
    });
    return this;
  }

  update(t) {
    let idx = 0;
    for (const w of this.wisps) {
      if (!w.on(t)) continue;
      const f = w.fade(t);
      if (f <= 0.001) continue;
      for (let i = 0; i < w.n && idx < this.maxPoints; i++) {
        const u = ((i / w.n + t * w.speed + w.seed * 0.137) % 1 + 1) % 1;
        const p = w.path(u, t, i);
        this.positions[idx * 3] = p[0];
        this.positions[idx * 3 + 1] = p[1];
        this.positions[idx * 3 + 2] = p[2];
        const a = w.alpha * f * Math.sin(Math.PI * u) * (u < 0.12 ? u / 0.12 : 1);
        this.alphas[idx] = Math.max(0, a);
        this.sizes[idx] = w.size * (0.5 + u * 1.6);
        idx++;
      }
    }
    this.points.geometry.setDrawRange(0, idx);
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aSize.needsUpdate = true;
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
  }
}

export function beam(scene, from, to, { r0 = 0.4, r1 = 1.6, color = '#bcd0ff', strength = 0.25 } = {}) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r0, r1, len, 40, 1, true);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uStrength: { value: strength }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float nv = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
        float f = pow(nv, 1.8);
        float v = clamp(vUv.y, 0.0, 1.0);
        float along = pow(v, 1.2) * smoothstep(1.0, 0.93, v);
        float streak = 0.74 + 0.26 * sin(vUv.x * 37.699);
        float a = clamp(f * along * streak * uStrength, 0.0, 1.0);
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.layers.set(1);
  scene.add(m);
  return m;
}

export function ribbon(scene, pts, { color = '#d6d0e4', radius = 0.055, opacity = 0.72 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 120, radius, 6, false);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float wave = fract(vUv.x * 3.0 - uTime * 0.55);
        float pulse = smoothstep(0.0, 0.25, wave) * smoothstep(1.0, 0.55, wave);
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        gl_FragColor = vec4(uColor, pulse * edge * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false
  });
  const m = new THREE.Mesh(geo, mat);
  m.layers.set(1);
  scene.add(m);
  return { mesh: m, update: (t) => (mat.uniforms.uTime.value = t) };
}

export function glow(scene, pos, { color = '#ffc070', size = 0.6, strength = 0.9 } = {}) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,220,160,0.55)');
  gr.addColorStop(1, 'rgba(255,180,100,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color: new THREE.Color(color).multiplyScalar(strength),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const sp = new THREE.Sprite(mat);
  sp.position.set(...pos);
  sp.scale.set(size, size, 1);
  sp.layers.set(1);
  scene.add(sp);
  return sp;
}

// BetaVersion Toon Studio ilhamli kivilcim / altin parcacik efekti
export class Sparks {
  constructor(scene, { origin = [0, 2, 0], count = 48, color = '#ffd86b', spread = 1.6, size = 0.12 } = {}) {
    this.origin = origin;
    this.count = count;
    this.spread = spread;
    this.pos = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(color),
      size,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.points = new THREE.Points(geo, mat);
    this.points.layers.set(1);
    scene.add(this.points);
  }

  update(t) {
    for (let i = 0; i < this.count; i++) {
      const life = ((t * 0.85 + i * 0.137) % 1 + 1) % 1;
      const ang = i * 2.39996;
      const r = life * this.spread * (0.4 + ((i * 7) % 10) * 0.08);
      this.pos[i * 3] = this.origin[0] + Math.cos(ang) * r;
      this.pos[i * 3 + 1] = this.origin[1] + life * 1.4 - life * life * 1.1;
      this.pos[i * 3 + 2] = this.origin[2] + Math.sin(ang) * r;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
