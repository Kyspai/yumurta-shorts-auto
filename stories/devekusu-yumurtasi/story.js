import { CamPath, smoother } from '/engine/src/camera.js';
import { Toon, Arm3D, flap, blinkAt } from '/engine/src/toon.js';
import { Smoke, beam, ribbon, HDR } from '/engine/src/fx.js';
import { D, flat, painted, stoneTex, woodTex, wallTex, carpetTex, ciniTex, frizTex, domeTex } from '/engine/src/paint.js';
import { holedWall, vistaMat, nightCityTex, dayGardenTex } from '/engine/src/vista.js';
import { kandil, voussoirArch, keySpot, shadows } from '/engine/src/props.js';

export const NAME = 'devekusu-yumurtasi';
export const FPS = 30;

const ANCHORS = {
  wide: 'koca',
  climb: 'yüzlerce',
  bakin: 'Bakın,',
  objection: 'güldü:',
  problem: 'geceleri',
  secret: 'sırrı',
  analogy: 'Tıpkı',
  reveal: 'örümcekleri',
  finale: 'Sinan'
};

const GRADE = {
  hall: [1.0, 0.98, 1.02],
  day: [1.03, 1.0, 0.95],
  dome: [0.95, 0.95, 1.08],
  study: [1.04, 1.0, 0.94]
};
const FACE = {
  hall: [1.0, 0.985, 0.96],
  day: [1.0, 1.0, 0.985],
  dome: [0.94, 0.96, 1.0],
  study: [1.0, 0.99, 0.96]
};
const tintFor = (set) => [
  FACE[set][0] / GRADE[set][0],
  FACE[set][1] / GRADE[set][1],
  FACE[set][2] / GRADE[set][2]
];

const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
const ramp = (t, a, b) => smoother((t - a) / Math.max(0.001, b - a));

export async function setup(ctx) {
  const { THREE, scene, W } = ctx;

  // Ortak dokular
  const tWall = D(wallTex('#5d628c'), { rep: [6, 3] });
  const tStone = D(stoneTex('#525678'), { rep: [6, 6] });
  const tWood = D(woodTex('#7d553f'), { rep: [3, 2] });
  const tCarpet = D(carpetTex(), { rep: [3, 3] });
  const tCini = D(ciniTex(), { rep: [10, 1] });
  const tFriz = D(frizTex(), { rep: [4, 1] });
  const tDome = D(domeTex(), { rep: [1, 1] });

  // =========================================================
  // SET 1 (x = 0): GECE CAMI ANA SALONU
  // =========================================================
  const hall = new THREE.Group();
  hall.position.set(0, 0, 0);
  scene.add(hall);

  hall.add(new THREE.HemisphereLight('#8892ee', '#4f427c', 1.45));
  const moonHall = keySpot('#a3b8ff', 2.8, [-6, 10, 9], [0, 2, -2], 0.55);
  hall.add(moonHall, moonHall.target);

  const floor1 = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), painted(tCarpet));
  floor1.rotation.x = -Math.PI / 2;
  floor1.receiveShadow = true;
  hall.add(floor1);

  const backWall1 = holedWall(20, 12, [-1.5, 2.2, 1.5, 5.6], painted(tWall), { tileW: 3, tileH: 3 });
  backWall1.position.set(0, 0, -5);
  hall.add(backWall1);

  const hSideR = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), painted(tWall));
  hSideR.position.set(8.5, 6, 4);
  hSideR.rotation.y = -Math.PI / 2;
  hall.add(hSideR);
  const hSideL = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), painted(tWall));
  hSideL.position.set(-8.5, 6, 4);
  hSideL.rotation.y = Math.PI / 2;
  hall.add(hSideL);

  // Pencere arkasinda boyali gece sehri panoramasi
  const vista1 = new THREE.Mesh(new THREE.PlaneGeometry(7, 5), vistaMat(nightCityTex(), { gain: 1.05 }));
  vista1.position.set(0, 3.8, -6.2);
  hall.add(vista1);

  // Cini supurgelik + friz (duvardan 5 cm onde -> titreme yok)
  const ciniPanel = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 0.92), painted(tCini));
  ciniPanel.position.set(0, 0.46, -4.94);
  hall.add(ciniPanel);
  const frizPanel = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 0.95), painted(tFriz));
  frizPanel.position.set(0, 1.5, -4.94);
  hall.add(frizPanel);

  // Kemer ve kubbe
  const arch1 = voussoirArch({ span: 12, rise: 3.6, stones: 19 });
  arch1.position.set(0, 5.6, -4.6);
  hall.add(arch1);

  const domeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(9.5, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshLambertMaterial({ map: tDome, side: THREE.BackSide })
  );
  domeMesh.position.set(0, 7.2, -1);
  hall.add(domeMesh);

  // Ana avize + kandiller + devekusu yumurtasi
  const lamp1 = kandil({ chain: 2.2, s: 1.05, light: 7.5, range: 11, decay: 1.6, halo: 0.72 });
  lamp1.group.position.set(0.65, 4.1, 0.15);
  hall.add(lamp1.group);

  const lamp2 = kandil({ chain: 2.6, s: 0.95, light: 5.5, range: 9, decay: 1.6, halo: 0.55 });
  lamp2.group.position.set(-2.4, 5.2, -1.5);
  hall.add(lamp2.group);

  // 3B Devekuşu yumurtasi (avize zincirinde)
  const eggGroup = new THREE.Group();
  const eggMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 20, 16),
    new THREE.MeshLambertMaterial({ color: '#f6eedb' })
  );
  eggMesh.scale.set(1, 1.28, 1);
  const eggCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.08, 0.06, 12),
    new THREE.MeshLambertMaterial({ color: '#c89b4b' })
  );
  eggCap.position.y = 0.21;
  eggGroup.add(eggMesh, eggCap);
  eggGroup.position.set(0.65, 2.22, 0.15);
  hall.add(eggGroup);

  // Ay isigi huzmesi
  const hallBeam = beam(hall, [0, 5.2, -4.8], [0.8, 0.2, 1.2], { r0: 0.6, r1: 2.1, color: '#9fb8ff', strength: 0.22 });

  // Karakterler (Set 1)
  const sinan = new Toon(hall, {
    height: 1.76,
    seed: 1,
    robe: '#2e3f6e',
    sash: '#b94148',
    hat: 'turban',
    hatColor: '#f2eadb',
    beard: 'long',
    beardColor: '#dcd9e4'
  }).setPos(-0.25, 0, 0.3);
  const armEgg = new Arm3D(hall, sinan);

  const visitor1 = new Toon(hall, {
    height: 1.68,
    seed: 2,
    robe: '#563c68',
    sash: '#d4a14c',
    hat: 'cap',
    hatColor: '#c9884a',
    beard: 'short',
    beardColor: '#4e4258'
  }).setPos(-2.2, 0, -0.4);

  const visitor2 = new Toon(hall, {
    height: 1.72,
    seed: 3,
    robe: '#355c63',
    sash: '#c85a48',
    hat: 'turban',
    hatColor: '#e5dccb',
    beard: 'none'
  }).setPos(2.1, 0, -0.6);

  shadows(hall);

  // =========================================================
  // SET 2 (x = 200): GUNDUZ MUTFAK / BENZETME SAHNESI
  // =========================================================
  const kitchen = new THREE.Group();
  kitchen.position.set(200, 0, 0);
  scene.add(kitchen);

  kitchen.add(new THREE.HemisphereLight('#c4d8ff', '#6a5b88', 1.55));
  const sunSpot = keySpot('#ffe4b4', 3.1, [205, 8, 6], [200, 1.5, -1], 0.6);
  kitchen.add(sunSpot, sunSpot.target);

  const floor2 = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), painted(tStone));
  floor2.rotation.x = -Math.PI / 2;
  floor2.receiveShadow = true;
  kitchen.add(floor2);

  const wall2 = holedWall(14, 8, [-1.4, 1.8, 1.4, 4.4], painted(D(wallTex('#6d79a6'), { rep: [4, 2] })), {
    tileW: 3,
    tileH: 3
  });
  wall2.position.set(0, 0, -3.5);
  kitchen.add(wall2);

  const kSideMat = painted(D(wallTex('#626e9a'), { rep: [4, 2] }));
  const kSideR = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), kSideMat);
  kSideR.position.set(5.5, 4, 2.5);
  kSideR.rotation.y = -Math.PI / 2;
  kitchen.add(kSideR);
  const kSideL = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), kSideMat);
  kSideL.position.set(-5.5, 4, 2.5);
  kSideL.rotation.y = Math.PI / 2;
  kitchen.add(kSideL);

  const vista2 = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.5), vistaMat(dayGardenTex(), { gain: 1.0 }));
  vista2.position.set(0, 3.1, -4.6);
  kitchen.add(vista2);

  const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.1), painted(tWood));
  table.position.set(0, 0.45, -0.6);
  kitchen.add(table);

  const spiceBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.16, 0.18, 16),
    new THREE.MeshLambertMaterial({ color: '#c44b3d' })
  );
  spiceBowl.position.set(0.3, 0.99, -0.5);
  kitchen.add(spiceBowl);

  // Gunes huzmesi + sicak ocak lambasi
  const kitLamp = kandil({ chain: 0.9, s: 0.8, light: 4.5, range: 6, decay: 1.6, halo: 0.45 });
  kitLamp.group.position.set(-1.3, 3.4, -0.5);
  kitchen.add(kitLamp.group);

  const cook = new Toon(kitchen, {
    height: 1.7,
    seed: 5,
    robe: '#405d7c',
    sash: '#d49d46',
    hat: 'cap',
    hatColor: '#f3ece0',
    beard: 'short',
    beardColor: '#56475c'
  }).setPos(-0.75, 0, -0.2);

  shadows(kitchen);

  // =========================================================
  // SET 3 (x = 300): GECE KUBBE & ORUMCEK KACIS SAHNESI
  // =========================================================
  const vault = new THREE.Group();
  vault.position.set(300, 0, 0);
  scene.add(vault);

  vault.add(new THREE.HemisphereLight('#808ce8', '#483b72', 1.35));
  const vaultMoon = keySpot('#9db8ff', 2.6, [304, 9, 7], [300, 2.2, 0], 0.55);
  vault.add(vaultMoon, vaultMoon.target);

  const vFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), painted(tStone));
  vFloor.rotation.x = -Math.PI / 2;
  vault.add(vFloor);

  const vWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), painted(tWall));
  vWall.position.set(0, 5, -4);
  vault.add(vWall);
  const vCini = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.1), painted(tCini));
  vCini.position.set(0, 0.55, -3.92);
  vault.add(vCini);
  const vFriz = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.95), painted(tFriz));
  vFriz.position.set(0, 1.65, -3.92);
  vault.add(vFriz);
  const vSideR = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), painted(tWall));
  vSideR.position.set(6.5, 5, 3);
  vSideR.rotation.y = -Math.PI / 2;
  vault.add(vSideR);
  const vSideL = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), painted(tWall));
  vSideL.position.set(-6.5, 5, 3);
  vSideL.rotation.y = Math.PI / 2;
  vault.add(vSideL);

  const vArch = voussoirArch({ span: 9, rise: 2.8, stones: 15 });
  vArch.position.set(0, 3.6, -3.7);
  vault.add(vArch);

  const vLamp = kandil({ chain: 1.4, s: 1.15, light: 7, range: 10, decay: 1.6, halo: 0.72 });
  vLamp.group.position.set(0, 4.4, 0);
  vault.add(vLamp.group);

  // Parlayan dev yumurta kesiti + koku seritleri
  const heroEgg = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 24, 20),
    new THREE.MeshLambertMaterial({ color: '#fbf4e2' })
  );
  heroEgg.scale.set(1, 1.3, 1);
  heroEgg.position.set(0, 2.1, 0);
  vault.add(heroEgg);

  const scentRibbon = ribbon(
    vault,
    [
      [0, 2.2, 0],
      [0.7, 2.7, 0.3],
      [1.3, 3.4, -0.2],
      [0.5, 4.1, 0.2],
      [-0.8, 4.6, -0.1]
    ],
    { color: '#c4dcff', radius: 0.045, opacity: 0.72 }
  );

  // Kacan 3B orumcekler
  const spiders = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#2a1a2c' })
    );
    sp.layers.set(1);
    vault.add(sp);
    spiders.push(sp);
  }

  shadows(vault);

  // Gece duman/koku parcaciklari
  const smoke = new Smoke(scene, { color: '#b9adb8', maxPoints: 3000, H: ctx.height, near: 1.5 });
  smoke.add({
    n: 80,
    size: 0.45,
    alpha: 0.28,
    speed: 0.24,
    seed: 1,
    on: (t) => t < W(ANCHORS.analogy),
    path: (u, t) => [
      0.65 + Math.sin(u * 9 + t * 1.4) * 0.35,
      2.2 + u * 5.2,
      0.15 + Math.cos(u * 7 + t) * 0.25
    ]
  });
  smoke.add({
    n: 70,
    size: 0.42,
    alpha: 0.3,
    speed: 0.28,
    seed: 3,
    on: (t) => t >= W(ANCHORS.analogy) && t < W(ANCHORS.reveal),
    path: (u, t) => [
      200.3 + Math.sin(u * 8 + t * 2) * 0.45,
      1.1 + u * 2.4,
      -0.5 + Math.cos(u * 6 + t) * 0.25
    ]
  });

  // =========================================================
  // KAMERA YOLU (tum zamanlar kelimeye bagli + seamless loop)
  // =========================================================
  const dur = ctx.words.length ? ctx.words[ctx.words.length - 1].end + 0.15 : 34;
  const tWide = Math.max(1.1, W(ANCHORS.wide));
  const tClimb = Math.max(2.6, W(ANCHORS.climb));
  const tBakin = Math.max(4.4, W(ANCHORS.bakin));
  const tObj = Math.max(tBakin + 2.6, W(ANCHORS.objection));
  const tProb = Math.max(tObj + 3.0, W(ANCHORS.problem));
  const tSecret = Math.max(tProb + 4.2, W(ANCHORS.secret));
  const tAnalogy = Math.max(tSecret + 2.8, W(ANCHORS.analogy));
  const tReveal = Math.max(tAnalogy + 4.2, W(ANCHORS.reveal));
  const tFinale = Math.max(tReveal + 3.4, W(ANCHORS.finale));
  const tLoop = Math.max(tFinale + 1.4, dur - 0.15);

  const START_POS = [0.1, 1.85, 3.15];
  const START_LOOK = [0.1, 1.72, 0.2];

  const cp = new CamPath(
    [
      // Ilk 5 saniyede 4 ayri goruntu!
      { t: 0, pos: START_POS, look: START_LOOK, fov: 48, creep: 0.28, drift: 0.06 },
      { t: tWide + 0.45, move: 'glide', dur: 0.85, pos: [0.6, 2.3, 5.4], look: [0.1, 2.8, -0.8], fov: 58, creep: 0.28, drift: 0.12 },
      { t: tClimb + 0.35, move: 'glide', dur: 1.05, pos: [1.6, 2.9, 3.5], look: [0.65, 2.5, 0.15], fov: 42, creep: 0.3, drift: 0.1 },
      { t: tBakin + 0.15, move: 'whip', dur: 0.32, pos: [-0.8, 1.75, 4.3], look: [-0.2, 1.65, -0.2], fov: 50, creep: 0.26, drift: 0.12 },
      // Ziyaretciler itiraz eder
      { t: tObj + 0.25, move: 'glide', dur: 1.1, pos: [-2.0, 1.7, 3.1], look: [-1.8, 1.6, -0.4], fov: 45, creep: 0.26, drift: 0.1 },
      // Geceleri tavan sorunu: bos duvara degil, once Sinan+avize sonra yumurta+kandil yakin plan
      { t: tProb + 0.2, move: 'glide', dur: 1.0, pos: [-0.7, 1.75, 3.6], look: [0.2, 2.05, 0.2], fov: 48, creep: 0.26, drift: 0.1 },
      { t: tProb + 2.2, move: 'glide', dur: 1.1, pos: [1.35, 2.45, 2.8], look: [0.65, 2.25, 0.15], fov: 40, creep: 0.28, drift: 0.08 },
      // Ikinci Bakin: yumurta kabugu sirri (Set 3'e whip pan)
      { t: tSecret + 0.15, move: 'whip', dur: 0.32, pos: [300.5, 2.2, 3.3], look: [300.0, 2.2, 0.0], fov: 46, creep: 0.28, drift: 0.1 },
      // Tek sert kesme: mutfak benzetmesi (Set 2)
      { t: tAnalogy, move: 'cut', pos: [200.2, 1.75, 3.5], look: [199.9, 1.45, -0.5], fov: 49, creep: 0.26, drift: 0.1 },
      // Orumceklerin kacisi (Set 3'e whip pan)
      { t: tReveal + 0.15, move: 'whip', dur: 0.32, pos: [301.1, 2.6, 3.8], look: [300.0, 2.7, 0.0], fov: 48, creep: 0.28, drift: 0.12 },
      // Final: Sinan gururlu (Set 1'e whip pan) -> son 1.2 sn'de tam baslangic karesine (START_POS) seamless loop!
      { t: tFinale + 0.1, move: 'whip', dur: 0.32, pos: [-0.2, 1.72, 2.8], look: [-0.2, 1.62, 0.25], fov: 42, creep: 0.22, drift: 0.05 },
      { t: tLoop, move: 'glide', dur: 1.15, pos: START_POS, look: START_LOOK, fov: 48, creep: 0.0, drift: 0.0 }
    ],
    { fps: FPS, creep: 0.27, drift: 0.11 }
  );

  cp.kick(tObj, 0.8);
  cp.kick(tSecret, 1.0);
  cp.kick(tFinale, 0.9);

  return {
    sets: { hall, kitchen, vault },
    cast: { sinan, visitor1, visitor2, cook },
    dyn: { lamp1, lamp2, kitLamp, vLamp, armEgg, eggGroup, heroEgg, scentRibbon, spiders, smoke, hallBeam },
    cp,
    times: { tBakin, tObj, tProb, tSecret, tAnalogy, tReveal, tFinale }
  };
}

export function CUES(ctx, st) {
  const { times } = st;
  // Ilk uc cue whoosh olmali (Hicaz muzik sahne degisimlerini bundan okur)
  return [
    { t: Math.max(0, times.tBakin - 0.1), type: 'whoosh', dur: 0.35 },
    { t: Math.max(0, times.tSecret - 0.1), type: 'whoosh', dur: 0.35 },
    { t: Math.max(0, times.tReveal - 0.1), type: 'whoosh', dur: 0.35 },
    { t: times.tObj, type: 'laugh', dur: 0.5 },
    { t: times.tProb, type: 'boom', dur: 0.65 },
    { t: times.tAnalogy, type: 'cut', dur: 0.2 },
    { t: times.tFinale, type: 'shimmer', dur: 0.9 }
  ];
}

export function frame(t, ctx, st) {
  const { env, A } = ctx;
  const { sets, cast, dyn, cp, times } = st;

  const cam = cp.at(t);
  const cx = cam.pos.x;
  const activeSet = cx < 100 ? 'hall' : cx < 250 ? 'day' : 'dome';

  sets.hall.visible = activeSet === 'hall';
  sets.kitchen.visible = activeSet === 'day';
  sets.vault.visible = activeSet === 'dome';

  // Kandil titremeleri
  dyn.lamp1.haloK = t < 2.2 ? 0.26 : 0.75;
  dyn.lamp1.flicker(t);
  dyn.lamp2.flicker(t + 1.3);
  dyn.kitLamp.flicker(t + 0.7);
  dyn.vLamp.flicker(t + 2.1);

  dyn.smoke.update(t);
  dyn.scentRibbon.update(t);

  // Yumurta hafif salinim
  dyn.eggGroup.position.x = 0.65 + Math.sin(t * 1.4) * 0.025;
  dyn.heroEgg.rotation.y = t * 0.55;

  // Orumceklerin yumurtadan kacisi
  const flee = ramp(t, times.tReveal - 0.2, times.tReveal + 2.4);
  dyn.spiders.forEach((sp, i) => {
    const ang = (i / 4) * Math.PI * 2 + 0.6;
    const rad = 0.6 + flee * 3.4;
    sp.position.set(Math.cos(ang) * rad, 2.2 + Math.sin(ang) * rad * 0.65, Math.sin(t * 5 + i) * 0.12);
  });

  const mouthVal = flap(env, t, FPS);
  const upLook = ramp(t, 1.0, 2.2);

  // Sinan (Set 1): ilk karede el gercekten 3B yumurtaya dokunur (Arm3D)
  const sinanTint = tintFor('hall');
  cast.sinan.setTint(sinanTint);
  cast.sinan.faceCamera(cam.pos);
  cast.sinan.draw({
    expr: t >= times.tFinale - 0.1 ? 'proud' : t >= times.tObj ? 'smug' : 'focused',
    mouth: t >= times.tFinale ? mouthVal * 0.6 : 0,
    look: lerp(0.55, 0.1, ramp(t, times.tFinale - 0.2, times.tFinale + 0.4)),
    lookY: t < 4.5 ? lerp(-0.15, -0.75, upLook) : -0.1,
    blink: blinkAt(t, 1, [A(ANCHORS.wide), A(ANCHORS.finale)]),
    noArmR: true,
    armL: [-22, 62],
    propL: 'scroll',
    tilt: lerp(4, -7, upLook),
    lit: 1,
    shade: '#d6d1f2',
    rim: { color: '#ffb45a', a: 0.38 }
  });
  dyn.armEgg.visible = activeSet === 'hall';
  if (activeSet === 'hall') {
    const eggTarget = dyn.eggGroup.position.clone().add(new ctx.THREE.Vector3(-0.12, 0.02, 0));
    dyn.armEgg.set(1, eggTarget, { sag: 0.05 });
    cast.sinan.castFrom(dyn.lamp1.flameAt());
  }

  // Ziyaretciler (konusmayan sabit, tepki kelimeden 2 kare once)
  const laughing = t >= A(ANCHORS.objection) && t < times.tProb;
  cast.visitor1.setTint(sinanTint);
  cast.visitor1.faceCamera(cam.pos);
  cast.visitor1.draw({
    expr: laughing ? 'laugh' : 'surprised',
    mouth: laughing ? mouthVal : 0,
    look: 0.4,
    lookY: -0.45,
    blink: blinkAt(t, 2, [A(ANCHORS.objection)]),
    armL: [-16, 65],
    armR: [24, 30],
    lit: 1,
    shade: '#d6d1f2',
    rim: { color: '#ffb45a', a: 0.3 }
  });
  cast.visitor1.castFrom(dyn.lamp1.flameAt());

  cast.visitor2.setTint(sinanTint);
  cast.visitor2.faceCamera(cam.pos);
  cast.visitor2.draw({
    expr: laughing ? 'grin' : 'worried',
    look: -0.35,
    lookY: -0.4,
    blink: blinkAt(t, 3, []),
    lit: -1,
    shade: '#d6d1f2',
    rim: { color: '#ffb45a', a: 0.25 }
  });
  cast.visitor2.castFrom(dyn.lamp1.flameAt());

  // Asci (Set 2 gunduz)
  cast.cook.setTint(tintFor('day'));
  cast.cook.faceCamera(cam.pos);
  cast.cook.draw({
    expr: 'surprised',
    look: 0.45,
    blink: blinkAt(t, 5, [A(ANCHORS.analogy)]),
    armR: [28, 40],
    lit: 1,
    shade: '#e8e3f4'
  });
  cast.cook.castFrom(dyn.kitLamp.flameAt());

  // Sahneye gore look (odak planla kapanir)
  const lookMap = {
    hall: { focus: 3.2, coc: t < 2.2 ? 2.4 : 0, range: 6, sat: 1.24, contrast: 1.16, lift: [0.125, 0.105, 0.19], bloom: 0.92, vignette: 0.2, tint: GRADE.hall },
    day: { focus: 3.6, coc: 1.8, range: 6, sat: 1.38, contrast: 1.14, lift: [0.11, 0.1, 0.15], bloom: 0.72, vignette: 0.16, tint: GRADE.day },
    dome: { focus: 3.5, coc: 1.6, range: 6, sat: 1.26, contrast: 1.18, lift: [0.13, 0.11, 0.205], bloom: 0.95, vignette: 0.14, tint: GRADE.dome }
  };

  const look = {
    ...lookMap[activeSet],
    blur: cp.moving > 0.15 ? 12 : 0,
    flash: cp.isCut ? 0.22 : 0
  };

  return { cam, look };
}
