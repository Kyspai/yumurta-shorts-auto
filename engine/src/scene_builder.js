import { CamPath, smoother } from './camera.js';
import { Toon, Arm3D, flap, blinkAt } from './toon.js';
import { CharacterRegistry } from './characters.js';
import { Smoke, Sparks, beam, ribbon, HDR } from './fx.js';
import { WeatherSystem, weatherForScene } from './weather.js';
import { D, painted, stoneTex, woodTex, wallTex, carpetTex, ciniTex, frizTex, domeTex } from './paint.js';
import { holedWall, vistaMat, nightCityTex, dayGardenTex } from './vista.js';
import { kandil, voussoirArch, keySpot, shadows } from './props.js';

const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
const ramp = (t, a, b) => smoother((t - a) / Math.max(0.001, b - a));

// ============================================================================
// KONUYA OZEL 3B HERO PROPLAR (Her hikaye kendi gercek 3B mekanizmasini gosterir)
// ============================================================================
function buildHeroProp(THREE, type, parent, textures) {
  const g = new THREE.Group();
  parent.add(g);
  const anims = [];

  if (type === 'mansion_tree_rails') {
    // 1) Raylar + kayan iki katli ahsap kosk + dev cinar agaci
    const railMat = new THREE.MeshLambertMaterial({ color: '#8f98ad' });
    for (const z of [-0.55, 0.55]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.08, 0.1), railMat);
      r.position.set(0, 0.05, z);
      g.add(r);
    }
    const house = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 1.3), new THREE.MeshLambertMaterial({ color: '#ece3d0' }));
    body.position.y = 0.85;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.7, 4), new THREE.MeshLambertMaterial({ color: '#a83c34' }));
    roof.position.y = 1.95;
    roof.rotation.y = Math.PI / 4;
    // Sicak pencereler (kontrollu HDR -> yanma yok)
    for (const wx of [-0.45, 0.45]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), new THREE.MeshBasicMaterial({ color: HDR(1.15, 0.95, 0.55) }));
      win.position.set(wx, 1.05, 0.66);
      house.add(win);
    }
    house.add(body, roof);
    house.position.set(-0.6, 0.06, 0);
    g.add(house);

    // Dev Cinar agaci (sagda)
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 10), new THREE.MeshLambertMaterial({ color: '#6b4735' }));
    trunk.position.set(1.65, 1.1, 0.1);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.3, 8), new THREE.MeshLambertMaterial({ color: '#6b4735' }));
    branch.position.set(1.05, 1.85, 0.1);
    branch.rotation.z = 1.05;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 12), new THREE.MeshLambertMaterial({ color: '#39754f' }));
    crown.position.set(1.6, 2.55, 0.1);
    g.add(trunk, branch, crown);

    anims.push((t, prog) => {
      house.position.x = -0.55 - prog * 1.35; // Kosk raylar uzerinde gercekten kayar!
      crown.rotation.y = Math.sin(t * 0.9) * 0.05;
    });
  } else if (type === 'dome_acoustic_jars') {
    // 2) Kubbe duvarina gomulu toprak akustik kupler + 3B yayilan ses dalgalari
    const jarMat = new THREE.MeshLambertMaterial({ color: '#b96944' });
    for (let i = 0; i < 7; i++) {
      const a = ((i - 3) / 3) * 1.15;
      const jar = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), jarMat);
      jar.scale.set(0.85, 1.25, 0.85);
      jar.position.set(Math.sin(a) * 2.4, 2.2 + Math.cos(a) * 0.9, -1.2);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.18, 10), jarMat);
      neck.position.set(jar.position.x, jar.position.y + 0.28, jar.position.z);
      g.add(jar, neck);
    }
    const rings = [];
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.025, 8, 32),
        new THREE.MeshBasicMaterial({ color: '#8cc4ff', transparent: true, opacity: 0.55 })
      );
      ring.position.set(0, 2.3, -0.5);
      ring.layers.set(1);
      g.add(ring);
      rings.push(ring);
    }
    anims.push((t) => {
      rings.forEach((r, i) => {
        const u = (t * 0.55 + i * 0.25) % 1;
        r.scale.setScalar(0.4 + u * 4.2);
        r.material.opacity = (1 - u) * 0.75;
      });
    });
  } else if (type === 'roman_harbor_sea') {
    // 3) Roma liman iskelesi + dalgalanan deniz + buyuyen beyaz mineral kristalleri
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 2.2), painted(textures.tStone));
    pier.position.set(0, 0.8, 0);
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshLambertMaterial({ color: '#275c8a', transparent: true, opacity: 0.85 })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = 0.55;
    g.add(pier, sea);

    const crystals = [];
    const cMat = new THREE.MeshLambertMaterial({ color: '#cfe8ff' });
    for (let i = 0; i < 8; i++) {
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), cMat);
      cr.position.set(-0.9 + (i % 4) * 0.6, 0.8 + Math.floor(i / 4) * 0.45, 1.12);
      cr.layers.set(1);
      g.add(cr);
      crystals.push(cr);
    }
    anims.push((t, prog) => {
      sea.position.y = 0.55 + Math.sin(t * 2.2) * 0.08;
      crystals.forEach((c, i) => {
        c.scale.setScalar(0.35 + prog * 1.15 + Math.sin(t * 3 + i) * 0.08);
        c.rotation.y = t * 0.8 + i;
      });
    });
  } else if (type === 'captain_map_table') {
    // 4) Kaptan masasi + dev parsomen harita + donen pirinc pusula gulu
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 1.5), painted(textures.tWood));
    desk.position.set(0, 0.47, 0);
    const mapMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.04, 1.15),
      new THREE.MeshLambertMaterial({ color: '#efe0be' })
    );
    mapMesh.position.set(0, 0.97, 0);
    const compass = new THREE.Group();
    const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 10, 24), new THREE.MeshLambertMaterial({ color: '#d8a84a' }));
    cRing.rotation.x = Math.PI / 2;
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.52, 4), new THREE.MeshBasicMaterial({ color: HDR(2.6, 1.1, 0.8) }));
    needle.rotation.z = Math.PI / 2;
    compass.add(cRing, needle);
    compass.position.set(0, 1.08, 0);
    g.add(desk, mapMesh, compass);
    anims.push((t) => {
      compass.rotation.y = t * 0.9;
    });
  } else if (type === 'antikythera_gears') {
    // 5) Donen antik bronz disli carklar
    const gearMat = new THREE.MeshLambertMaterial({ color: '#b58d4a' });
    const gears = [];
    const specs = [
      { x: 0, y: 2.1, r: 0.72, spd: 0.9 },
      { x: 0.92, y: 2.55, r: 0.44, spd: -1.45 },
      { x: -0.82, y: 1.7, r: 0.38, spd: -1.7 }
    ];
    for (const s of specs) {
      const gg = new THREE.Group();
      gg.add(new THREE.Mesh(new THREE.TorusGeometry(s.r, 0.08, 8, 20), gearMat));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.1), gearMat);
        tooth.position.set(Math.cos(a) * (s.r + 0.08), Math.sin(a) * (s.r + 0.08), 0);
        tooth.rotation.z = a;
        gg.add(tooth);
      }
      gg.position.set(s.x, s.y, 0);
      g.add(gg);
      gears.push({ gg, spd: s.spd });
    }
    anims.push((t) => {
      gears.forEach((x) => (x.gg.rotation.z = t * x.spd));
    });
  } else if (type === 'astronomy_astrolabe') {
    // 6) Donen ic ice pirinc usturlap / gok kuresi halkalari
    const brass = new THREE.MeshLambertMaterial({ color: '#d4a64a' });
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.95 - i * 0.22, 0.045, 10, 28), brass);
      r.position.set(0, 2.05, 0);
      g.add(r);
      rings.push(r);
    }
    const earth = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), new THREE.MeshLambertMaterial({ color: '#4678b4' }));
    earth.position.set(0, 2.05, 0);
    g.add(earth);
    anims.push((t) => {
      rings[0].rotation.y = t * 0.6;
      rings[1].rotation.x = t * 0.85;
      rings[2].rotation.z = t * 1.1;
    });
  } else if (type === 'lab_experiment') {
    // 7) Modern bilim laboratuvari deney masasi + bobin + cam tup
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.2), new THREE.MeshLambertMaterial({ color: '#4e5870' }));
    bench.position.set(0, 0.45, 0);
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.35, 16), new THREE.MeshLambertMaterial({ color: '#c87e44' }));
    coil.position.set(0, 1.55, 0);
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 10, 20), new THREE.MeshLambertMaterial({ color: '#9aa6bf' }));
    topRing.rotation.x = Math.PI / 2;
    topRing.position.set(0, 2.25, 0);
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshLambertMaterial({ color: '#9ad4ff' }));
    spark.position.set(0, 2.55, 0);
    g.add(bench, coil, topRing, spark);
    anims.push((t) => {
      spark.rotation.y = t * 4.0;
      spark.scale.setScalar(0.85 + Math.sin(t * 9) * 0.25);
    });
  } else {
    // 6) Genel bilimsel / mimari mekanizma (egik vida / su terazisi / icat modeli)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.75, 0.35, 16), painted(textures.tStone));
    base.position.set(0, 0.18, 0);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 2.6, 16, 1, true),
      new THREE.MeshLambertMaterial({ color: '#7ea8d8', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    tube.position.set(0, 1.7, 0);
    tube.rotation.z = -0.45;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 10), new THREE.MeshLambertMaterial({ color: '#c89b4b' }));
    core.position.copy(tube.position);
    core.rotation.copy(tube.rotation);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), new THREE.MeshLambertMaterial({ color: '#9ed0ff' }));
    orb.position.set(0.45, 2.6, 0);
    orb.layers.set(1);
    g.add(base, tube, core, orb);
    anims.push((t) => {
      core.rotation.y = t * 2.2;
      orb.position.y = 2.55 + Math.sin(t * 2.4) * 0.14;
    });
  }

  return { group: g, update: (t, prog) => anims.forEach((fn) => fn(t, prog)) };
}

// ============================================================================
// ANA STORY FACTORY: Her yeni konu kendi 3B setleri + proplari + karakterleriyle kurulur
// ============================================================================
export function createDynamicStory(config) {
  const {
    name,
    theme = 'ottoman',
    envType = null, // 'harbor_outdoor' | 'ship_cabin' | 'ancient_workshop' | 'ottoman_dome'
    camStyle = 'orbital_reveal', // 'orbital_reveal' | 'low_hero_climb' | 'closeup_pullback'
    heroProp = 'dome_acoustic_jars',
    leadId = 'lead',
    leadArchetype = 'ottoman_elder',
    sideArchetype = 'ottoman_young',
    anchors = {}
  } = config;

  const env = envType || (
    heroProp === 'roman_harbor_sea' || heroProp === 'mansion_tree_rails' ? 'harbor_outdoor'
    : heroProp === 'captain_map_table' ? 'ship_cabin'
    : theme === 'ancient' ? 'ancient_workshop'
    : 'ottoman_dome'
  );

  const PALETTES = {
    ottoman: { wall: '#5d628c', stone: '#525678', dayWall: '#6d79a6', accent: '#b8323a' },
    ancient: { wall: '#6c6284', stone: '#5e5672', dayWall: '#827aa6', accent: '#c48f44' },
    science: { wall: '#4d6088', stone: '#465475', dayWall: '#6380ad', accent: '#3d98a8' },
    modern:  { wall: '#525d7d', stone: '#4b536b', dayWall: '#6c7ea8', accent: '#b6444a' }
  };
  const pal = PALETTES[theme] || PALETTES.ottoman;

  const GRADE = {
    main: [1.0, 0.98, 1.02],
    day:  [1.03, 1.0, 0.95],
    mech: [0.95, 0.95, 1.08]
  };
  const FACE = {
    main: [1.0, 0.985, 0.96],
    day:  [1.0, 1.0, 0.985],
    mech: [0.94, 0.96, 1.0]
  };
  const tintFor = (s) => [FACE[s][0] / GRADE[s][0], FACE[s][1] / GRADE[s][1], FACE[s][2] / GRADE[s][2]];

  return {
    NAME: name,
    FPS: 30,

    async setup(ctx) {
      const { THREE, scene, W } = ctx;
      const reg = new CharacterRegistry();

      const tWall = D(wallTex(pal.wall), { rep: [6, 3] });
      const tStone = D(stoneTex(pal.stone), { rep: [6, 6] });
      const tWood = D(woodTex('#7d553f'), { rep: [3, 2] });
      const tCarpet = D(carpetTex(), { rep: [3, 3] });
      const tCini = D(ciniTex(), { rep: [10, 1] });
      const tFriz = D(frizTex(), { rep: [4, 1] });
      const tDome = D(domeTex(), { rep: [1, 1] });
      const textures = { tWall, tStone, tWood, tCarpet, tCini, tFriz, tDome };

      // SET 1 (x = 0): KONUYA OZEL 8 TAMAMEN FARKLI 3B DUNYA MIMARISI
      const setMain = new THREE.Group();
      scene.add(setMain);
      setMain.add(new THREE.HemisphereLight('#8892ee', '#4f427c', 1.05));
      const moon = keySpot('#b8ccff', 3.8, [-6, 10, 9], [0, 2, -2], 0.58);
      setMain.add(moon, moon.target);

      const lamp1 = kandil({ chain: 1.9, s: 1.05, light: 7.5, range: 11, decay: 1.6, halo: 0.68 });

      if (env === 'harbor_outdoor') {
        // ACIK HAVA: Gece gokyuzu, ufuk, tas rihtim/bahce, antik sutunlar ve fener diregi (kapali oda YOK!)
        const sky = new THREE.Mesh(new THREE.PlaneGeometry(34, 18), vistaMat(nightCityTex(), { gain: 1.15 }));
        sky.position.set(0, 6.5, -8.5);
        setMain.add(sky);
        for (const s of [-1, 1]) {
          const sSky = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), vistaMat(nightCityTex(), { gain: 1.0 }));
          sSky.position.set(s * 11, 6.5, 1);
          sSky.rotation.y = -s * Math.PI / 2;
          setMain.add(sSky);
        }
        const ground = new THREE.Mesh(
          new THREE.PlaneGeometry(26, 26),
          heroProp === 'mansion_tree_rails'
            ? new THREE.MeshLambertMaterial({ color: '#335946' })
            : painted(tStone)
        );
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        setMain.add(ground);
        // Sutun dizisi veya bahce parmakligi
        for (let i = -3; i <= 3; i++) {
          if (i === 0) continue;
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.6, 12), painted(tStone));
          col.position.set(i * 2.4, 2.3, -4.8);
          setMain.add(col);
        }
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 8), new THREE.MeshLambertMaterial({ color: '#42475e' }));
        post.position.set(1.75, 2.1, 0.3);
        setMain.add(post);
        lamp1.group.position.set(1.75, 4.4, 0.3);
        setMain.add(lamp1.group);
        // Ikinci sicak rihtim feneri (acik havada sicak-soguk kontrastini guclendirir)
        const lampHarbor2 = kandil({ chain: 1.2, s: 0.95, light: 6.5, range: 10, decay: 1.5, halo: 0.65 });
        lampHarbor2.group.position.set(-2.1, 3.6, -1.2);
        setMain.add(lampHarbor2.group);
      } else if (env === 'ship_cabin') {
        // GEMI KAPTAN KAMARASI: Ahsap govde, kaburgalar, yuvarlak pirinc lombozlar, okyanus manzarasi
        const deck = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), painted(tWood));
        deck.rotation.x = -Math.PI / 2;
        setMain.add(deck);
        const stern = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), painted(tWood));
        stern.position.set(0, 4.5, -4.2);
        setMain.add(stern);
        for (const s of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), painted(tWood));
          sw.position.set(s * 6.5, 4.5, 2.5);
          sw.rotation.y = -s * Math.PI / 2;
          setMain.add(sw);
        }
        // 3 yuvarlak pirinc lomboz pencere + gece okyanusu
        for (const px of [-2.4, 0, 2.4]) {
          const glass = new THREE.Mesh(new THREE.CircleGeometry(0.68, 20), vistaMat(nightCityTex(), { gain: 1.1 }));
          glass.position.set(px, 3.1, -4.12);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.08, 10, 24), new THREE.MeshLambertMaterial({ color: '#c89b4b' }));
          ring.position.set(px, 3.1, -4.08);
          setMain.add(glass, ring);
        }
        lamp1.group.position.set(1.2, 4.2, 0.2);
        setMain.add(lamp1.group);
      } else if (env === 'ancient_workshop') {
        // ANTIK TAS ATOLYE / GOZLEMEVI: Tas sutunlu dairesel avlu + calisma tezgahlari
        const floorA = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), painted(tStone));
        floorA.rotation.x = -Math.PI / 2;
        setMain.add(floorA);
        const skyA = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), vistaMat(nightCityTex(), { gain: 1.1 }));
        skyA.position.set(0, 6.2, -7.2);
        setMain.add(skyA);
        for (let i = -3; i <= 3; i++) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.4, 14), painted(tWall));
          col.position.set(i * 2.3, 2.7, -4.5);
          setMain.add(col);
        }
        const beamTop = new THREE.Mesh(new THREE.BoxGeometry(16, 0.7, 1.0), painted(tStone));
        beamTop.position.set(0, 5.6, -4.5);
        setMain.add(beamTop);
        for (const s of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(18, 10), painted(tWall));
          sw.position.set(s * 7.8, 5, 2.5);
          sw.rotation.y = -s * Math.PI / 2;
          setMain.add(sw);
        }
        lamp1.group.position.set(1.5, 4.3, 0.2);
        setMain.add(lamp1.group);
      } else if (env === 'medieval_castle') {
        // ORTACAG TAS KALE: Mazgalli tas burc duvarlari + kule kemeri
        const floorC = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), painted(tStone));
        floorC.rotation.x = -Math.PI / 2;
        setMain.add(floorC);
        const wallC = holedWall(20, 11, [-0.9, 2.4, 0.9, 5.2], painted(tStone), { tileW: 2.5, tileH: 2.5 });
        wallC.position.set(0, 0, -4.8);
        setMain.add(wallC);
        for (const s of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(18, 11), painted(tStone));
          sw.position.set(s * 7.5, 5.5, 2.5);
          sw.rotation.y = -s * Math.PI / 2;
          setMain.add(sw);
        }
        const skyC = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), vistaMat(nightCityTex(), { gain: 1.0 }));
        skyC.position.set(0, 3.8, -6.0);
        setMain.add(skyC);
        lamp1.group.position.set(1.4, 4.1, 0.2);
        setMain.add(lamp1.group);
      } else if (env === 'modern_lab') {
        // MODERN LABORATUVAR: Temiz panelli duvarlar + cam pencere + celik zemin
        const floorL = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshLambertMaterial({ color: '#424962' }));
        floorL.rotation.x = -Math.PI / 2;
        setMain.add(floorL);
        const wallL = holedWall(18, 10, [-2.2, 2.0, 2.2, 5.0], new THREE.MeshLambertMaterial({ color: '#586485' }), { tileW: 3, tileH: 3 });
        wallL.position.set(0, 0, -4.5);
        setMain.add(wallL);
        for (const s of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.MeshLambertMaterial({ color: '#4d5878' }));
          sw.position.set(s * 7.2, 5, 2.5);
          sw.rotation.y = -s * Math.PI / 2;
          setMain.add(sw);
        }
        const skyL = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), vistaMat(nightCityTex(), { gain: 1.1 }));
        skyL.position.set(0, 3.5, -5.6);
        setMain.add(skyL);
        lamp1.group.position.set(1.5, 4.3, 0.2);
        setMain.add(lamp1.group);
      } else if (env === 'desert_caravan') {
        // COL KERVANSARAYI: Sicak kum zemini + tas kemerli col avlusu + yildizli gece
        const sand = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.MeshLambertMaterial({ color: '#8f7254' }));
        sand.rotation.x = -Math.PI / 2;
        setMain.add(sand);
        const skyD = new THREE.Mesh(new THREE.PlaneGeometry(34, 18), vistaMat(nightCityTex(), { gain: 1.1 }));
        skyD.position.set(0, 6.8, -8.2);
        setMain.add(skyD);
        for (const s of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), vistaMat(nightCityTex(), { gain: 1.0 }));
          sw.position.set(s * 10, 6.2, 1.5);
          sw.rotation.y = -s * Math.PI / 2;
          setMain.add(sw);
        }
        const archD = voussoirArch({ span: 9, rise: 3.2, stones: 15, colorA: '#b98856', colorB: '#e6d3b3' });
        archD.position.set(0, 2.4, -4.5);
        setMain.add(archD);
        lamp1.group.position.set(1.5, 4.2, 0.2);
        setMain.add(lamp1.group);
      } else if (env === 'astronomy_tower') {
        // GOZLEMEVI KULESI: Acik yildizli gokyuzu + yuvarlak tas korkuluk + rasat kemeri
        const floorT = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), painted(tStone));
        floorT.rotation.x = -Math.PI / 2;
        setMain.add(floorT);
        const skyT = new THREE.Mesh(new THREE.PlaneGeometry(34, 18), vistaMat(nightCityTex(), { gain: 1.2 }));
        skyT.position.set(0, 6.5, -7.5);
        setMain.add(skyT);
        for (const s of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), vistaMat(nightCityTex(), { gain: 1.05 }));
          sw.position.set(s * 9.5, 6.2, 1.5);
          sw.rotation.y = -s * Math.PI / 2;
          setMain.add(sw);
        }
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(14, 1.1, 0.6), painted(tStone));
        parapet.position.set(0, 0.55, -4.4);
        setMain.add(parapet);
        lamp1.group.position.set(1.6, 4.3, 0.2);
        setMain.add(lamp1.group);
      } else {
        // OSMANLI KUBBELI SALON: Kemer, cini, friz, hali
        const floor1 = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), painted(tCarpet));
        floor1.rotation.x = -Math.PI / 2;
        floor1.receiveShadow = true;
        setMain.add(floor1);
        const backWall1 = holedWall(20, 12, [-1.5, 2.2, 1.5, 5.6], painted(tWall), { tileW: 3, tileH: 3 });
        backWall1.position.set(0, 0, -5);
        setMain.add(backWall1);
        for (const s of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), painted(tWall));
          sw.position.set(s * 8.5, 6, 4);
          sw.rotation.y = -s * Math.PI / 2;
          setMain.add(sw);
        }
        const vista1 = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), vistaMat(nightCityTex(), { gain: 1.05 }));
        vista1.position.set(0, 3.8, -6.2);
        setMain.add(vista1);
        const friz1 = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 0.95), painted(tFriz));
        friz1.position.set(0, 1.5, -4.94);
        setMain.add(friz1);
        const cini1 = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 0.92), painted(tCini));
        cini1.position.set(0, 0.46, -4.94);
        setMain.add(cini1);
        const arch1 = voussoirArch({ span: 12, rise: 3.6, stones: 19, colorA: pal.accent });
        arch1.position.set(0, 5.6, -4.6);
        setMain.add(arch1);
        lamp1.group.position.set(1.35, 4.3, 0.2);
        setMain.add(lamp1.group);
      }

      const hero1 = buildHeroProp(THREE, heroProp, setMain, textures);
      hero1.group.position.set(0.6, 0, -0.4);

      beam(setMain, [0, 5.2, -4.8], [0.8, 0.2, 1.2], { r0: 0.6, r1: 2.1, color: '#9fb8ff', strength: 0.22 });

      // Karakterler (CharacterRegistry ile kilitli ve farkli kiyafetli!)
      const lead = new Toon(setMain, reg.resolve(leadId, leadArchetype)).setPos(-0.75, 0, 0.45);
      const critic = new Toon(setMain, reg.resolve('critic', sideArchetype)).setPos(-2.35, 0, -0.4);
      const witness = new Toon(setMain, reg.resolve('witness', sideArchetype, { hat: 'beret' })).setPos(2.35, 0, -0.5);
      const armLead = new Arm3D(setMain, lead);
      shadows(setMain);

      // SET 2 (x = 200): GUNDUZ BENZETME / AVLU SAHNESI
      const setDay = new THREE.Group();
      setDay.position.set(200, 0, 0);
      scene.add(setDay);
      setDay.add(new THREE.HemisphereLight('#c4d8ff', '#6a5b88', 1.55));
      const sunSpot = keySpot('#ffe4b4', 3.1, [205, 8, 6], [200, 1.5, -1], 0.6);
      setDay.add(sunSpot, sunSpot.target);

      const floor2 = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), painted(tStone));
      floor2.rotation.x = -Math.PI / 2;
      setDay.add(floor2);
      const wall2 = holedWall(14, 8, [-1.4, 1.8, 1.4, 4.4], painted(D(wallTex(pal.dayWall), { rep: [4, 2] })), { tileW: 3, tileH: 3 });
      wall2.position.set(0, 0, -3.5);
      setDay.add(wall2);
      for (const s of [-1, 1]) {
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), painted(D(wallTex(pal.dayWall), { rep: [4, 2] })));
        sw.position.set(s * 5.8, 4, 2.5);
        sw.rotation.y = -s * Math.PI / 2;
        setDay.add(sw);
      }
      const vista2 = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.5), vistaMat(dayGardenTex(), { gain: 1.0 }));
      vista2.position.set(0, 3.1, -4.6);
      setDay.add(vista2);
      const dayLamp = kandil({ chain: 0.9, s: 0.8, light: 4.5, range: 6, decay: 1.6, halo: 0.45 });
      dayLamp.group.position.set(-1.3, 3.4, -0.5);
      setDay.add(dayLamp.group);
      const helper = new Toon(setDay, reg.resolve('helper', sideArchetype, { hat: 'cap' })).setPos(-0.7, 0, -0.2);
      const dayTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.1), painted(tWood));
      dayTable.position.set(0.3, 0.45, -0.6);
      setDay.add(dayTable);
      shadows(setDay);

      // SET 3 (x = 300): GECE YAKIN PLAN MEKANIZMA / SIR SAHNESI
      const setMech = new THREE.Group();
      setMech.position.set(300, 0, 0);
      scene.add(setMech);
      setMech.add(new THREE.HemisphereLight('#808ce8', '#483b72', 1.35));
      const mMoon = keySpot('#9db8ff', 2.6, [304, 9, 7], [300, 2.2, 0], 0.55);
      setMech.add(mMoon, mMoon.target);

      const mFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), painted(tStone));
      mFloor.rotation.x = -Math.PI / 2;
      setMech.add(mFloor);
      const mWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), painted(tWall));
      mWall.position.set(0, 5, -4);
      setMech.add(mWall);
      const mFriz = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.95), painted(tFriz));
      mFriz.position.set(0, 1.65, -3.92);
      setMech.add(mFriz);
      for (const s of [-1, 1]) {
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), painted(tWall));
        sw.position.set(s * 6.5, 5, 3);
        sw.rotation.y = -s * Math.PI / 2;
        setMech.add(sw);
      }
      const mLamp = kandil({ chain: 1.3, s: 1.1, light: 7, range: 10, decay: 1.6, halo: 0.7 });
      mLamp.group.position.set(0, 4.4, 0);
      setMech.add(mLamp.group);
      const heroMech = buildHeroProp(THREE, heroProp, setMech, textures);
      heroMech.group.position.set(0, 0.2, 0);
      const flowRibbon = ribbon(
        setMech,
        [[0, 1.4, 0], [0.8, 2.2, 0.3], [1.2, 3.0, -0.2], [0.2, 3.8, 0.2], [-0.9, 4.2, -0.1]],
        { color: '#c4dcff', radius: 0.045, opacity: 0.72 }
      );
      shadows(setMech);

      // SET 4 (x = 100): TARTISMA / ITIRAZ MEYDANI (Karsit karakterler, kemerli avlu, sicak mesale)
      const setCrowd = new THREE.Group();
      setCrowd.position.set(100, 0, 0);
      scene.add(setCrowd);
      setCrowd.add(new THREE.HemisphereLight('#c4a488', '#3c2e48', 1.25));
      const cSpot = keySpot('#ffbe78', 3.2, [104, 8, 6], [100, 1.8, -0.5], 0.62);
      setCrowd.add(cSpot, cSpot.target);
      const cFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), painted(tStone));
      cFloor.rotation.x = -Math.PI / 2;
      setCrowd.add(cFloor);
      const cWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), painted(D(wallTex(pal.wall || '#5e4c6b'), { rep: [4, 2] })));
      cWall.position.set(0, 5, -4.2);
      setCrowd.add(cWall);
      const cArch = voussoirArch({ span: 6.4, rise: 2.6, stones: 13, colorA: '#b97b54', colorB: '#e8d7be' });
      cArch.position.set(0, 2.2, -3.6);
      setCrowd.add(cArch);
      for (const s of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.8, 12), painted(tStone));
        col.position.set(s * 2.8, 2.4, -2.2);
        setCrowd.add(col);
      }
      const cLamp = kandil({ chain: 1.0, s: 0.95, light: 5.8, range: 9, decay: 1.6, halo: 0.55 });
      cLamp.group.position.set(0, 4.1, -0.4);
      setCrowd.add(cLamp.group);
      const crowdCritic = new Toon(setCrowd, reg.resolve('critic', sideArchetype)).setPos(-0.75, 0, -0.35);
      const crowdWitness = new Toon(setCrowd, reg.resolve('witness', sideArchetype, { hat: 'beret' })).setPos(0.95, 0, -0.55);
      shadows(setCrowd);

      // SET 5 (x = 400): PANORAMIK GOZLEM TERASI (Genis gece manzarasi + isik huzmesi + anit)
      const setVista = new THREE.Group();
      setVista.position.set(400, 0, 0);
      scene.add(setVista);
      setVista.add(new THREE.HemisphereLight('#7894d8', '#2a2240', 1.25));
      const vSpot = keySpot('#ffd394', 3.0, [405, 9, 6], [400, 2.0, -1], 0.65);
      setVista.add(vSpot, vSpot.target);
      const vFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), painted(tStone));
      vFloor.rotation.x = -Math.PI / 2;
      setVista.add(vFloor);
      const vSky = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), vistaMat(nightCityTex(), { gain: 1.25 }));
      vSky.position.set(0, 6.2, -7.2);
      setVista.add(vSky);
      const vRail = new THREE.Mesh(new THREE.BoxGeometry(10, 0.9, 0.35), painted(tStone));
      vRail.position.set(0, 0.45, -2.8);
      setVista.add(vRail);
      const vLamp = kandil({ chain: 1.1, s: 1.0, light: 5.5, range: 9, decay: 1.6, halo: 0.6 });
      vLamp.group.position.set(1.6, 4.2, -0.5);
      setVista.add(vLamp.group);
      const vistaBeam = beam(setVista, [-2.2, 7.2, -1.8], [0.4, 0.2, -0.6], { r0: 0.35, r1: 2.1, color: '#cfe0ff', strength: 0.24 });
      const vistaHero = buildHeroProp(THREE, heroProp, setVista, textures);
      vistaHero.group.position.set(0.6, 0.1, -1.5);
      vistaHero.group.scale.setScalar(0.88);
      const vistaLead = new Toon(setVista, reg.resolve(leadId, leadArchetype)).setPos(-1.1, 0, -0.2);
      shadows(setVista);

      // Atmosferik parcaciklar + konuya ozel 3B hava durumu & kivilcim motoru
      const smoke = new Smoke(scene, { color: '#b9adb8', maxPoints: 2400, H: ctx.height, near: 1.5 });
      smoke.add({
        n: 60, size: 0.4, alpha: 0.24, speed: 0.22, seed: 2,
        on: () => true,
        path: (u, t) => [0.6 + Math.sin(u * 8 + t) * 0.4, 1.4 + u * 4.5, -0.4 + Math.cos(u * 6 + t) * 0.3]
      });
      const weather = new WeatherSystem(setMain, {
        mode: weatherForScene(env),
        count: 200,
        H: ctx.height,
        origin: [0, 0.2, 0],
        radius: 7.5
      });
      const sparks = new Sparks(setMech, {
        origin: [0, 1.55, 0],
        count: 52,
        H: ctx.height,
        color: '#ffd27a'
      });

      const PROP_BY_SCENE = {
        harbor_outdoor: 'lantern',
        ship_cabin: 'compass',
        modern_lab: 'flask',
        ancient_workshop: 'magnifier',
        medieval_castle: 'sword',
        astronomy_tower: 'compass',
        desert_caravan: 'lantern',
        ottoman_dome: 'scroll'
      };
      const leadProp = PROP_BY_SCENE[env] || 'scroll';

      // HER CUMLEYE YENI SAHNE KURALI (ZORUNLU): ctx.words icinden gercek cumle baslangiclarini cikar
      const dur = ctx.words.length ? ctx.words[ctx.words.length - 1].end + 0.15 : 35;
      const pick = (k, def) => {
        const t = anchors[k] ? W(anchors[k]) : 0;
        return t > 0.2 ? t : def;
      };
      const tBakin = pick('bakin', 4.6);
      const tObj = Math.max(tBakin + 2.8, pick('objection', 8.5));
      const tProb = Math.max(tObj + 3.2, pick('problem', 12.5));
      const tSecret = Math.max(tProb + 4.2, pick('secret', 17.5));
      const tAnalogy = Math.max(tSecret + 3.2, pick('analogy', 21.5));
      const tReveal = Math.max(tAnalogy + 4.0, pick('reveal', 26.5));
      const tFinale = Math.max(tReveal + 3.4, pick('finale', dur - 3.6));
      const tLoop = Math.max(tFinale + 1.1, dur - 0.15);

      const sentenceTimes = [0];
      if (ctx.words && ctx.words.length > 2) {
        for (let i = 0; i < ctx.words.length - 1; i++) {
          const rawW = String(ctx.words[i].w || ctx.words[i].word || '').trim();
          const nextStart = ctx.words[i + 1].start;
          if (/[.!?…]["”']?$/.test(rawW) && nextStart - sentenceTimes[sentenceTimes.length - 1] >= 1.4 && nextStart < dur - 1.2) {
            sentenceTimes.push(nextStart);
          }
        }
      }
      // Yedek guvenlik: eger noktalama azsa her ~3.4 sn'de bir kesin sahne degisimi ekle
      if (sentenceTimes.length < 7) {
        sentenceTimes.length = 0;
        const count = Math.max(8, Math.round(dur / 3.5));
        for (let i = 0; i < count; i++) sentenceTimes.push((i / count) * (dur - 1.2));
      }

      const START_POS = [-0.2, 1.95, 4.5];
      const START_LOOK = [0.05, 1.55, -0.35];

      // 5 ayri 3B dunya arasinda her cumlede FARKLI set + FARKLI kadraj (art arda ayni sahne IMKANSIZ)
      const SHOT_DECK = [
        { set: 'main',  pos: START_POS,              look: START_LOOK,             fov: 48 }, // 0: Ana dunya genis acilis
        { set: 'vista', pos: [400.4, 2.25, 4.2],     look: [400.0, 1.7, -1.0],     fov: 50 }, // 1: Panoramik gozlem terasi + isik huzmesi
        { set: 'crowd', pos: [100.3, 1.78, 3.6],     look: [100.0, 1.55, -0.4],    fov: 46 }, // 2: Itiraz / tartisma avlusu
        { set: 'mech',  pos: [300.6, 2.05, 3.7],     look: [300.0, 1.75, 0.0],     fov: 46 }, // 3: 3B mekanizma + kivilcimlar
        { set: 'day',   pos: [200.2, 1.75, 3.5],     look: [199.9, 1.45, -0.5],    fov: 49 }, // 4: Aydinlik gunduz karsilastirma seti
        { set: 'main',  pos: [1.55, 2.15, 3.1],      look: [0.25, 1.65, -0.35],    fov: 43 }, // 5: Ana dunya dramatik yan yakin plan
        { set: 'mech',  pos: [301.35, 2.45, 4.1],    look: [300.0, 1.85, 0.0],     fov: 48 }, // 6: 3B mekanizma ust aci + akis seridi
        { set: 'crowd', pos: [99.1, 1.85, 3.3],      look: [100.2, 1.6, -0.4],     fov: 45 }, // 7: Tartisma avlusu ters aci
        { set: 'vista', pos: [398.9, 1.85, 3.4],     look: [400.1, 1.65, -0.9],    fov: 45 }, // 8: Teras final acisi
        { set: 'main',  pos: [-0.45, 1.72, 2.95],    look: [-0.55, 1.62, 0.35],    fov: 42 }  // 9: Ana kahraman zafer yakin plani
      ];

      const camKeys = [];
      let prevSet = null;
      for (let i = 0; i < sentenceTimes.length; i++) {
        let shot = SHOT_DECK[i % SHOT_DECK.length];
        if (i === sentenceTimes.length - 1 && prevSet !== 'main') {
          shot = SHOT_DECK[SHOT_DECK.length - 1];
        } else if (shot.set === prevSet) {
          shot = SHOT_DECK[(i + 1) % SHOT_DECK.length];
        }
        prevSet = shot.set;
        camKeys.push({
          t: sentenceTimes[i],
          move: i === 0 ? 'glide' : 'cut',
          pos: shot.pos,
          look: shot.look,
          fov: shot.fov,
          creep: 0.24,
          drift: 0.08
        });
      }
      // Seamless loop: son 0.55 sn'de yumusakca baslangic acisina don
      camKeys.push({ t: tLoop, move: 'glide', dur: 0.55, pos: START_POS, look: START_LOOK, fov: 48, creep: 0.0, drift: 0.0 });

      const cp = new CamPath(camKeys, { fps: 30, creep: 0.24, drift: 0.08 });
      cp.punch(tSecret, 4.0, 0.3);
      cp.punch(tFinale, 3.5, 0.3);

      return {
        sets: { setMain, setCrowd, setDay, setMech, setVista },
        cast: { [leadId]: lead, critic, witness, helper },
        mirrors: { crowdCritic, crowdWitness, vistaLead },
        dyn: { lamp1, cLamp, dayLamp, mLamp, vLamp, hero1, heroMech, vistaHero, vistaBeam, armLead, flowRibbon, smoke, weather, sparks, leadProp },
        cp,
        times: { tBakin, tObj, tProb, tSecret, tAnalogy, tReveal, tFinale, dur, sentenceCount: sentenceTimes.length }
      };
    },

    CUES(ctx, st) {
      const { times } = st;
      // Kulak tirmalayan kamera/whoosh/cut sesleri YOK; sadece sir ve finalde yumusak muzik vurgusu
      return [
        { t: Math.max(0, times.tSecret - 0.35), type: 'rise', dur: 0.6 },
        { t: times.tFinale, type: 'shimmer', dur: 0.85 }
      ];
    },

    frame(t, ctx, st) {
      const { env, A } = ctx;
      const { sets, cast, dyn, cp, times } = st;
      const mir = st.mirrors || {};
      const cam = cp.at(t);
      const cx = cam.pos.x;
      const activeSet = cx < 50 ? 'main' : cx < 150 ? 'crowd' : cx < 250 ? 'day' : cx < 350 ? 'mech' : 'vista';

      sets.setMain.visible = activeSet === 'main';
      sets.setCrowd.visible = activeSet === 'crowd';
      sets.setDay.visible = activeSet === 'day';
      sets.setMech.visible = activeSet === 'mech';
      sets.setVista.visible = activeSet === 'vista';

      dyn.lamp1.haloK = t < 2.0 ? 0.3 : 0.72;
      dyn.lamp1.flicker(t);
      dyn.cLamp.flicker(t + 0.4);
      dyn.dayLamp.flicker(t + 0.7);
      dyn.mLamp.flicker(t + 1.9);
      dyn.vLamp.flicker(t + 2.5);

      const mechProg = ramp(t, times.tSecret - 0.5, times.tReveal + 2.5);
      dyn.hero1.update(t, mechProg);
      dyn.heroMech.update(t, mechProg);
      dyn.vistaHero.update(t, mechProg);
      dyn.flowRibbon.update(t);
      dyn.smoke.update(t);
      dyn.weather.update(t, activeSet === 'main' ? 1.0 : 0.0);
      dyn.sparks.update(t, activeSet === 'mech' ? (0.45 + mechProg * 0.55) : 0.0);

      const mouthVal = flap(env, t, 30);
      const lead = cast[leadId];
      const mainTint = tintFor('main');
      const hopPulse = (t0, durH = 0.42) => {
        const u = (t - t0) / durH;
        return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
      };
      const leadHop = hopPulse(times.tFinale, 0.45);
      const criticHop = hopPulse(times.tObj, 0.4);

      lead.setTint(mainTint);
      lead.faceCamera(cam.pos);
      lead.draw({
        expr: t >= times.tFinale - 0.1 ? 'proud' : t >= times.tObj ? 'smug' : 'focused',
        mouth: t >= times.tFinale ? mouthVal * 0.65 : 0,
        look: lerp(0.45, 0.08, ramp(t, times.tFinale - 0.2, times.tFinale + 0.4)),
        blink: blinkAt(t, 1, [A(anchors.wide || ''), A(anchors.finale || '')]),
        tilt: Math.sin(t * 2.1) * 2.2,
        squash: 1 + Math.sin(t * 3.2) * 0.015 + leadHop * 0.06,
        hop: leadHop * 0.55,
        noArmR: true,
        armL: [-20 + Math.sin(t * 2.6) * 8, 62 - mouthVal * 16],
        propL: dyn.leadProp,
        lit: 1,
        shade: '#d6d1f2',
        rim: { color: '#ffb45a', a: 0.36 }
      });
      dyn.armLead.visible = activeSet === 'main';
      if (activeSet === 'main') {
        dyn.armLead.set(1, [0.25, 1.35 + Math.sin(t * 3.1) * 0.06, -0.25], { sag: 0.05 });
        lead.castFrom(dyn.lamp1.flameAt());
      }

      const laughing = t >= times.tObj - 0.1 && t < times.tProb;
      cast.critic.setTint(mainTint);
      cast.critic.faceCamera(cam.pos);
      cast.critic.draw({
        expr: laughing ? 'laugh' : 'surprised',
        mouth: laughing ? mouthVal : 0,
        look: 0.4,
        blink: blinkAt(t, 2, []),
        squash: 1 + criticHop * 0.07,
        hop: criticHop * 0.65,
        armL: laughing ? [-35, 32] : [-18, 65],
        armR: laughing ? [35, 32] : [18, 65],
        lit: 1,
        shade: '#d6d1f2'
      });
      cast.critic.castFrom(dyn.lamp1.flameAt());

      cast.witness.setTint(mainTint);
      cast.witness.faceCamera(cam.pos);
      cast.witness.draw({
        expr: laughing ? 'grin' : 'worried',
        look: -0.35,
        blink: blinkAt(t, 3, []),
        tilt: Math.sin(t * 1.8 + 1.2) * 2.5,
        sweat: !laughing && t > times.tProb,
        lit: -1,
        shade: '#d6d1f2'
      });
      cast.witness.castFrom(dyn.lamp1.flameAt());

      cast.helper.setTint(tintFor('day'));
      cast.helper.faceCamera(cam.pos);
      cast.helper.draw({
        expr: 'surprised',
        look: 0.4,
        blink: blinkAt(t, 5, []),
        walkPhase: activeSet === 'day' ? t * 4.5 : 0,
        lit: 1,
        shade: '#e8e3f4'
      });
      cast.helper.castFrom(dyn.dayLamp.flameAt());

      mir.crowdCritic.setTint(mainTint);
      mir.crowdCritic.faceCamera(cam.pos);
      mir.crowdCritic.draw({
        expr: laughing ? 'laugh' : 'angry',
        mouth: activeSet === 'crowd' ? mouthVal : 0,
        look: 0.35,
        blink: blinkAt(t, 6, []),
        armL: [-32, 34],
        armR: [32, 34],
        lit: 1,
        shade: '#d6d1f2'
      });
      mir.crowdCritic.castFrom(dyn.cLamp.flameAt());

      mir.crowdWitness.setTint(mainTint);
      mir.crowdWitness.faceCamera(cam.pos);
      mir.crowdWitness.draw({
        expr: 'surprised',
        look: -0.3,
        blink: blinkAt(t, 7, []),
        sweat: true,
        lit: -1,
        shade: '#d6d1f2'
      });
      mir.crowdWitness.castFrom(dyn.cLamp.flameAt());

      mir.vistaLead.setTint(mainTint);
      mir.vistaLead.faceCamera(cam.pos);
      mir.vistaLead.draw({
        expr: t >= times.tReveal ? 'proud' : 'focused',
        mouth: activeSet === 'vista' ? mouthVal * 0.75 : 0,
        look: 0.28,
        blink: blinkAt(t, 8, []),
        tilt: Math.sin(t * 2.0) * 2.0,
        armL: [-22, 56],
        propL: dyn.leadProp,
        lit: 1,
        shade: '#d6d1f2',
        rim: { color: '#9ec4ff', a: 0.4 }
      });
      mir.vistaLead.castFrom(dyn.vLamp.flameAt());

      const lookMap = {
        main:  { focus: 3.4, coc: t < 2.2 ? 2.2 : 0, range: 6, sat: 1.24, contrast: 1.16, lift: [0.125, 0.105, 0.19], bloom: 0.9, vignette: 0.2, tint: GRADE.main },
        crowd: { focus: 3.3, coc: 1.4, range: 6, sat: 1.28, contrast: 1.18, lift: [0.135, 0.105, 0.16], bloom: 0.82, vignette: 0.22, tint: [1.06, 0.98, 0.94] },
        day:   { focus: 3.6, coc: 1.6, range: 6, sat: 1.38, contrast: 1.14, lift: [0.11, 0.1, 0.15], bloom: 0.72, vignette: 0.16, tint: GRADE.day },
        mech:  { focus: 3.8, coc: 1.5, range: 6, sat: 1.26, contrast: 1.18, lift: [0.13, 0.11, 0.205], bloom: 0.92, vignette: 0.14, tint: GRADE.mech },
        vista: { focus: 3.8, coc: 1.5, range: 6, sat: 1.22, contrast: 1.18, lift: [0.115, 0.11, 0.21], bloom: 0.88, vignette: 0.18, tint: [0.95, 1.0, 1.08] }
      };

      return {
        cam,
        look: {
          ...lookMap[activeSet],
          blur: 0,
          flash: 0
        }
      };
    }
  };
}
