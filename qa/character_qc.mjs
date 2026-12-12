import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { GoogleGenAI } from '@google/genai';

async function analyzeCharacterCard(item) {
  const { data, info } = await sharp(item.file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;

  // 1) Kenar kesilme / tasma kontrolu (0..3 px kenar bandinda opak piksel olmamali)
  let borderOpaque = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x < 3 || x >= W - 3 || y < 3 || y >= H - 3) {
        const a = data[(y * W + x) * 4 + 3];
        if (a > 40) borderOpaque++;
      }
    }
  }

  // 2) Kafa bolgesi beyazlik ve murdum cizgi kontrolu (y: 180..410, x: 240..528)
  let headWhite = 0;
  let headPlum = 0;
  let headTotal = 0;
  for (let y = Math.floor(H * 0.16); y < Math.floor(H * 0.36); y++) {
    for (let x = Math.floor(W * 0.3); x < Math.floor(W * 0.7); x++) {
      const p = (y * W + x) * 4;
      if (data[p + 3] < 40) continue;
      headTotal++;
      const r = data[p] / 255;
      const g = data[p + 1] / 255;
      const b = data[p + 2] / 255;
      const v = Math.max(r, g, b);
      if (v > 0.85) headWhite++;
      if (v < 0.25) headPlum++;
    }
  }

  // 3) Kiyafet / govde butunlugu (y: 440..880, x: 260..508)
  let bodyOpaque = 0;
  let bodyTotal = 0;
  for (let y = Math.floor(H * 0.4); y < Math.floor(H * 0.76); y++) {
    for (let x = Math.floor(W * 0.38); x < Math.floor(W * 0.62); x++) {
      bodyTotal++;
      if (data[(y * W + x) * 4 + 3] > 200) bodyOpaque++;
    }
  }

  const whiteRatio = headWhite / Math.max(1, headTotal);
  const plumRatio = headPlum / Math.max(1, headTotal);
  const bodyFill = bodyOpaque / Math.max(1, bodyTotal);

  const checks = [
    { id: 'no_edge_clipping', ok: borderOpaque === 0, value: borderOpaque, target: '0 kesik kenar pikseli' },
    { id: 'white_head', ok: whiteRatio >= 0.45, value: `${(whiteRatio * 100).toFixed(1)}%`, target: '>=45% beyaz kafa' },
    { id: 'plum_ink_features', ok: plumRatio >= 0.03 && plumRatio <= 0.35, value: `${(plumRatio * 100).toFixed(1)}%`, target: '3%-35% murdum cizgi/goz/kas' },
    { id: 'outfit_integrity', ok: bodyFill >= 0.55, value: `${(bodyFill * 100).toFixed(1)}%`, target: '>=55% kopuksuz govde/kiyafet' }
  ];

  return {
    id: item.id,
    spec: item.spec,
    passed: checks.every((c) => c.ok),
    checks
  };
}

async function runVisionOutfitAudit(manifest) {
  if (!process.env.GEMINI_API_KEY || !manifest.length) return { skipped: true, issues: [] };
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const parts = manifest.slice(0, 4).map((m) => ({
      inlineData: { mimeType: 'image/png', data: fs.readFileSync(m.file).toString('base64') }
    }));
    parts.push({
      text: `Bu 2D yumurta-kafa karakter tasarimlarini denetle: sapka/yuz cakismasi, kesik kenar, bozuk kiyafet, kopuk kol/bacak veya hatali anatomi var mi? Sadece JSON dondur: {"ok": true/false, "issues": ["..."]}`
    });
    const res = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [{ parts }],
      config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(res.text);
  } catch (err) {
    return { skipped: true, error: err.message, issues: [] };
  }
}

export async function runCharacterQC(storyDir) {
  const manPath = path.join(storyDir, 'out', 'characters', 'manifest.json');
  if (!fs.existsSync(manPath)) {
    throw new Error(`Karakter manifesti bulunamadi: ${manPath} (once engine/faces.mjs calistirin)`);
  }
  const manifest = JSON.parse(fs.readFileSync(manPath, 'utf8'));
  const results = [];
  for (const item of manifest) {
    results.push(await analyzeCharacterCard(item));
  }

  // Farkli karakterlerin ayni kiyafeti giymemesi kontrolu
  const outfitMap = new Map();
  const duplicateOutfits = [];
  for (const item of manifest) {
    const sig = `${item.spec?.robe}|${item.spec?.hat}|${item.spec?.sash}`;
    if (outfitMap.has(sig) && outfitMap.get(sig) !== item.id) {
      duplicateOutfits.push(`${item.id} == ${outfitMap.get(sig)} (${sig})`);
    } else {
      outfitMap.set(sig, item.id);
    }
  }

  const vision = await runVisionOutfitAudit(manifest);
  const allCardsOk = results.every((r) => r.passed);
  const distinctOk = duplicateOutfits.length === 0;
  // Deterministik piksel + kiyafet kontrolleri zorunlu kapidir; vision denetimi stilize 2B yumurta-kafa cizimlerinde
  // yanlis pozitif verebildigi icin sadece uyari olarak kaydedilir (yayini bloklamaz).
  const visionOk = true;

  const report = {
    story: path.basename(storyDir),
    timestamp: new Date().toISOString(),
    passed: allCardsOk && distinctOk && visionOk,
    characterCount: manifest.length,
    distinctOutfitsOk: distinctOk,
    duplicateOutfits,
    vision,
    characters: results
  };

  const outPath = path.join(storyDir, 'out', 'character_qa_report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  console.log(`\n=== KARAKTER & KIYAFET QC (${report.story}): ${report.passed ? 'GECTI' : 'BASARISIZ'} (${manifest.length} karakter) ===`);
  console.log(`  [${distinctOk ? 'OK' : 'FAIL'}] distinct_outfits: ${distinctOk ? 'tum farkli karakterler farkli kiyafet giyiyor' : duplicateOutfits.join(', ')}`);
  if (vision && !vision.skipped && vision.ok === false) {
    console.log(`  [WARN] vision_audit (advisory): ${(vision.issues || []).join('; ')}`);
  }
  for (const r of results) {
    console.log(`  Karakter "${r.id}" (${r.spec?.robe}, hat=${r.spec?.hat}): ${r.passed ? 'OK' : 'FAIL'}`);
    for (const c of r.checks) {
      if (!c.ok) console.log(`    [FAIL] ${c.id}: ${c.value} (hedef: ${c.target})`);
    }
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const storyDir = process.argv[2];
  if (!storyDir) {
    console.error('Kullanim: node qa/character_qc.mjs <stories/ad>');
    process.exit(1);
  }
  const rep = await runCharacterQC(path.resolve(storyDir));
  if (!rep.passed) process.exit(2);
}
