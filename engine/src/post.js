import * as THREE from 'three';

function mkRT(w, h, { depth = false, type = THREE.HalfFloatType } = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat
  });
  if (depth) {
    rt.depthTexture = new THREE.DepthTexture(w, h);
    rt.depthTexture.type = THREE.UnsignedIntType;
  }
  return rt;
}

const FULL_VS = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export class Post {
  constructor(renderer, W, H) {
    this.renderer = renderer;
    this.W = W;
    this.H = H;

    this.rtWorld = mkRT(W, H, { depth: true });
    this.rtNormal = mkRT(W, H);
    this.rtInk = mkRT(W, H);
    this.rtLens = mkRT(W, H);
    this.rtChars = mkRT(W, H);
    this.rtComp = mkRT(W, H);

    // 5 seviye bloom
    this.bloomRTs = [4, 8, 16, 32, 64].map((d) => [
      mkRT(Math.max(4, Math.floor(W / d)), Math.max(4, Math.floor(H / d))),
      mkRT(Math.max(4, Math.floor(W / d)), Math.max(4, Math.floor(H / d)))
    ]);

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quadScene.add(this.quad);

    this.normalMat = new THREE.MeshNormalMaterial();

    // 3) Ink pass (layer 0 derinlik + normal kirilmasi)
    this.inkMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        tNormal: { value: null },
        uRes: { value: new THREE.Vector2(W, H) },
        uNear: { value: 0.1 },
        uFar: { value: 400.0 },
        uInkColor: { value: new THREE.Color('#0b0a0c') },
        uInkNear: { value: (3.4 * W) / 1080 },
        uInkFar: { value: (2.2 * W) / 1080 },
        uStrength: { value: 0.95 },
        uDepthThresh: { value: 0.022 },
        uNormalThresh: { value: 0.3 },
        uFogInk: { value: 0.45 }
      },
      vertexShader: FULL_VS,
      fragmentShader: `
        uniform sampler2D tColor, tDepth, tNormal;
        uniform vec2 uRes;
        uniform float uNear, uFar, uInkNear, uInkFar, uStrength, uDepthThresh, uNormalThresh, uFogInk;
        uniform vec3 uInkColor;
        varying vec2 vUv;

        float linDepth(vec2 uv) {
          float d = texture2D(tDepth, uv).r;
          float z = d * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
        }

        void main() {
          vec4 col = texture2D(tColor, vUv);
          float z = linDepth(vUv);
          float w = mix(uInkNear, uInkFar, clamp((z - 4.0) / 60.0, 0.0, 1.0));
          vec2 px = w / uRes;

          float dz = max(
            max(abs(linDepth(vUv + vec2(px.x, 0.0)) - z), abs(linDepth(vUv - vec2(px.x, 0.0)) - z)),
            max(abs(linDepth(vUv + vec2(0.0, px.y)) - z), abs(linDepth(vUv - vec2(0.0, px.y)) - z))
          ) / max(1.0, z);

          vec3 n0 = texture2D(tNormal, vUv).rgb;
          vec2 npx = px * 0.34;
          float dn = max(
            max(length(texture2D(tNormal, vUv + vec2(npx.x, 0.0)).rgb - n0),
                length(texture2D(tNormal, vUv - vec2(npx.x, 0.0)).rgb - n0)),
            max(length(texture2D(tNormal, vUv + vec2(0.0, npx.y)).rgb - n0),
                length(texture2D(tNormal, vUv - vec2(0.0, npx.y)).rgb - n0))
          );

          float eD = smoothstep(uDepthThresh, uDepthThresh * 2.4, dz);
          float eN = smoothstep(uNormalThresh, uNormalThresh * 1.9, dn);
          float e = max(eD, eN * 0.72);
          float far01 = clamp((z - 30.0) / 90.0, 0.0, 1.0);
          float k = clamp(e * uStrength * (1.0 - far01 * uFogInk), 0.0, 1.0);
          gl_FragColor = vec4(mix(col.rgb, uInkColor, k), 1.0);
        }
      `
    });

    // 4) Lens DoF pass (altin aci)
    this.lensMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uRes: { value: new THREE.Vector2(W, H) },
        uNear: { value: 0.1 },
        uFar: { value: 400.0 },
        uFocus: { value: 6.0 },
        uCoc: { value: 0.0 },
        uRange: { value: 6.0 }
      },
      vertexShader: FULL_VS,
      fragmentShader: `
        uniform sampler2D tColor, tDepth;
        uniform vec2 uRes;
        uniform float uNear, uFar, uFocus, uCoc, uRange;
        varying vec2 vUv;

        float linDepth(vec2 uv) {
          float d = texture2D(tDepth, uv).r;
          float z = d * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
        }

        float cocOf(float z) {
          float d = z - uFocus;
          float mul = d < 0.0 ? 2.2 : 1.0;
          float cap = d < 0.0 ? 1.7 : 1.0;
          return clamp(abs(d) * mul / max(0.5, uRange), 0.0, cap) * uCoc;
        }

        void main() {
          vec4 base = texture2D(tColor, vUv);
          if (uCoc <= 0.05) {
            gl_FragColor = base;
            return;
          }
          float z0 = linDepth(vUv);
          float rad = cocOf(z0) * (uRes.x / 1080.0);
          if (rad < 0.5) {
            gl_FragColor = base;
            return;
          }
          vec3 acc = base.rgb;
          float wSum = 1.0;
          const float GA = 2.3999632;
          for (int i = 1; i <= 12; i++) {
            float r = sqrt(float(i) / 12.0) * rad;
            float a = float(i) * GA;
            vec2 off = vec2(cos(a), sin(a)) * r / uRes;
            vec2 uv = clamp(vUv + off, vec2(0.001), vec2(0.999));
            float zi = linDepth(uv);
            float ci = cocOf(zi) * (uRes.x / 1080.0);
            float w = zi > z0 ? 1.0 : smoothstep(0.0, 2.0, ci);
            acc += texture2D(tColor, uv).rgb * w;
            wSum += w;
          }
          gl_FragColor = vec4(acc / wSum, 1.0);
        }
      `
    });

    // 6) Composite layer 0 (lens) + layer 1 (chars/fx)
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tWorld: { value: null },
        tChars: { value: null }
      },
      vertexShader: FULL_VS,
      fragmentShader: `
        uniform sampler2D tWorld, tChars;
        varying vec2 vUv;
        void main() {
          vec4 w = texture2D(tWorld, vUv);
          vec4 c = texture2D(tChars, vUv);
          gl_FragColor = vec4(w.rgb * (1.0 - c.a) + c.rgb, 1.0);
        }
      `
    });

    // 7) Bloom extract & blur
    this.brightMat = new THREE.ShaderMaterial({
      uniforms: { tIn: { value: null }, uThresh: { value: 1.0 }, uKnee: { value: 0.12 } },
      vertexShader: FULL_VS,
      fragmentShader: `
        uniform sampler2D tIn;
        uniform float uThresh, uKnee;
        varying vec2 vUv;
        void main() {
          vec3 c = max(vec3(0.0), texture2D(tIn, vUv).rgb);
          float br = max(c.r, max(c.g, c.b));
          float rq = clamp(br - uThresh + uKnee, 0.0, 2.0 * uKnee);
          rq = (rq * rq) / max(0.0001, 4.0 * uKnee);
          float k = max(rq, br - uThresh) / max(br, 0.0001);
          gl_FragColor = vec4(c * max(0.0, k), 1.0);
        }
      `
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { tIn: { value: null }, uDir: { value: new THREE.Vector2(1, 0) } },
      vertexShader: FULL_VS,
      fragmentShader: `
        uniform sampler2D tIn;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main() {
          vec3 s = texture2D(tIn, vUv).rgb * 0.227027;
          s += texture2D(tIn, vUv + uDir * 1.3846).rgb * 0.316216;
          s += texture2D(tIn, vUv - uDir * 1.3846).rgb * 0.316216;
          s += texture2D(tIn, vUv + uDir * 3.2307).rgb * 0.070270;
          s += texture2D(tIn, vUv - uDir * 3.2307).rgb * 0.070270;
          gl_FragColor = vec4(s, 1.0);
        }
      `
    });

    // 8) Final grade
    this.gradeMat = new THREE.ShaderMaterial({
      uniforms: {
        tComp: { value: null },
        tB0: { value: null },
        tB1: { value: null },
        tB2: { value: null },
        tB3: { value: null },
        tB4: { value: null },
        uBloom: { value: 0.9 },
        uSat: { value: 1.12 },
        uContrast: { value: 1.06 },
        uLift: { value: new THREE.Vector3(0.055, 0.045, 0.09) },
        uGain: { value: new THREE.Vector3(1, 1, 1) },
        uTint: { value: new THREE.Vector3(1, 1, 1) },
        uVignette: { value: 0.22 },
        uFlash: { value: 0.0 }
      },
      vertexShader: FULL_VS,
      fragmentShader: `
        uniform sampler2D tComp, tB0, tB1, tB2, tB3, tB4;
        uniform float uBloom, uSat, uContrast, uVignette, uFlash;
        uniform vec3 uLift, uGain, uTint;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tComp, vUv).rgb;
          vec3 b = texture2D(tB0, vUv).rgb * 0.5
                 + texture2D(tB1, vUv).rgb * 0.8
                 + texture2D(tB2, vUv).rgb * 1.5
                 + texture2D(tB3, vUv).rgb * 2.6
                 + texture2D(tB4, vUv).rgb * 2.8;
          b /= 1.0 + 0.45 * max(b.r, max(b.g, b.b));
          c += b * uBloom;
          c *= uTint;
          float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(luma), c, uSat);
          c = (c - 0.5) * uContrast + 0.5;
          c = c * uGain + uLift;
          vec2 p = vUv * 2.0 - 1.0;
          float vig = 1.0 - clamp(dot(p, p) * uVignette, 0.0, 0.65);
          c *= vig;
          c = mix(c, vec3(1.0), clamp(uFlash, 0.0, 1.0));
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }
      `
    });
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  render(scene, camera, look = {}) {
    const r = this.renderer;

    // 1) World layer 0
    camera.layers.set(0);
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.rtWorld);
    r.setClearColor('#191026', 1);
    r.clear(true, true, true);
    r.render(scene, camera);

    // 2) World normals
    const prevOverride = scene.overrideMaterial;
    scene.overrideMaterial = this.normalMat;
    r.setRenderTarget(this.rtNormal);
    r.setClearColor('#000000', 1);
    r.clear(true, true, false);
    r.render(scene, camera);
    scene.overrideMaterial = prevOverride;

    // 3) Ink
    this.inkMat.uniforms.tColor.value = this.rtWorld.texture;
    this.inkMat.uniforms.tDepth.value = this.rtWorld.depthTexture;
    this.inkMat.uniforms.tNormal.value = this.rtNormal.texture;
    this.inkMat.uniforms.uNear.value = camera.near;
    this.inkMat.uniforms.uFar.value = camera.far;
    this._pass(this.inkMat, this.rtInk);

    // 4) Lens DoF
    this.lensMat.uniforms.tColor.value = this.rtInk.texture;
    this.lensMat.uniforms.tDepth.value = this.rtWorld.depthTexture;
    this.lensMat.uniforms.uNear.value = camera.near;
    this.lensMat.uniforms.uFar.value = camera.far;
    this.lensMat.uniforms.uFocus.value = look.focus ?? 6;
    this.lensMat.uniforms.uCoc.value = look.coc ?? 0;
    this.lensMat.uniforms.uRange.value = look.range ?? 6;
    this._pass(this.lensMat, this.rtLens);

    // 5) Characters & FX (layer 1)
    camera.layers.set(1);
    const prevBg = scene.background;
    scene.background = null;
    r.setRenderTarget(this.rtChars);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    r.render(scene, camera);
    scene.background = prevBg;
    camera.layers.enableAll();

    // 6) Composite
    this.compMat.uniforms.tWorld.value = this.rtLens.texture;
    this.compMat.uniforms.tChars.value = this.rtChars.texture;
    this._pass(this.compMat, this.rtComp);

    // 7) 5-level HDR bloom
    let prevTex = this.rtComp.texture;
    for (let i = 0; i < this.bloomRTs.length; i++) {
      const [rtA, rtB] = this.bloomRTs[i];
      if (i === 0) {
        this.brightMat.uniforms.tIn.value = prevTex;
        this._pass(this.brightMat, rtA);
      } else {
        this.blurMat.uniforms.tIn.value = prevTex;
        this.blurMat.uniforms.uDir.value.set(1.2 / rtA.width, 0);
        this._pass(this.blurMat, rtA);
      }
      this.blurMat.uniforms.tIn.value = rtA.texture;
      this.blurMat.uniforms.uDir.value.set(0, 1.2 / rtB.height);
      this._pass(this.blurMat, rtB);
      prevTex = rtB.texture;
    }

    // 8) Final grade -> screen
    const gu = this.gradeMat.uniforms;
    gu.tComp.value = this.rtComp.texture;
    gu.tB0.value = this.bloomRTs[0][1].texture;
    gu.tB1.value = this.bloomRTs[1][1].texture;
    gu.tB2.value = this.bloomRTs[2][1].texture;
    gu.tB3.value = this.bloomRTs[3][1].texture;
    gu.tB4.value = this.bloomRTs[4][1].texture;
    gu.uBloom.value = look.bloom ?? 0.9;
    gu.uSat.value = look.sat ?? 1.12;
    gu.uContrast.value = look.contrast ?? 1.06;
    const lift = look.lift ?? [0.055, 0.045, 0.09];
    gu.uLift.value.set(lift[0], lift[1], lift[2]);
    const gain = look.gain ?? [1, 1, 1];
    gu.uGain.value.set(gain[0], gain[1], gain[2]);
    const tint = look.tint ?? [1, 1, 1];
    gu.uTint.value.set(tint[0], tint[1], tint[2]);
    gu.uVignette.value = look.vignette ?? 0.22;
    gu.uFlash.value = look.flash ?? 0;

    this._pass(this.gradeMat, null);
  }
}
