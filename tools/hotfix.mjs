import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const REPO = process.env.GITHUB_REPOSITORY || 'Kyspai/yumurta-shorts-auto';
const RUN_ID = process.env.FAILED_RUN_ID || process.argv[2];
const CONCLUSION = process.env.FAILED_CONCLUSION || 'failure';

const PATCHABLE_FILES = [
  'engine/src/scene_builder.js',
  'engine/src/post.js',
  'engine/src/toon.js',
  'engine/render.mjs',
  'qa/qc.mjs',
  'qa/autofix.mjs',
  'tools/generate_story.mjs',
  'tools/bosluk_kes.mjs',
  'tools/mix.mjs',
  'publish/publish.mjs'
];

function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', ...opts });
}

async function generateWithFallback(ai, prompt, json = false) {
  for (const model of ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']) {
    for (let a = 1; a <= 2; a++) {
      try {
        return await ai.models.generateContent({
          model,
          contents: [{ parts: [{ text: prompt }] }],
          config: json ? { responseMimeType: 'application/json' } : undefined
        });
      } catch {
        await new Promise((r) => setTimeout(r, a * 3000));
      }
    }
  }
  return null;
}

async function main() {
  if (!RUN_ID) {
    console.log('FAILED_RUN_ID verilmedi, cikiliyor.');
    return;
  }

  let logText = '';
  try {
    logText = sh('gh', ['run', 'view', String(RUN_ID), '--repo', REPO, '--log-failed']).slice(-14000);
  } catch {
    try {
      logText = sh('gh', ['run', 'view', String(RUN_ID), '--repo', REPO, '--log']).slice(-14000);
    } catch (e) {
      logText = String(e.message);
    }
  }

  const fixes = [];

  // KURAL 1: Timeout / cancelled -> render olcegini hafiflet
  if (CONCLUSION === 'cancelled' || /The operation was canceled|timeout/i.test(logText)) {
    const wfPath = path.resolve('.github/workflows/auto-short.yml');
    let wf = fs.readFileSync(wfPath, 'utf8');
    if (wf.includes("--scale=${{ github.event.inputs.scale || '0.5' }}")) {
      wf = wf.replace("--scale=${{ github.event.inputs.scale || '0.5' }}", "--scale=${{ github.event.inputs.scale || '0.4' }}");
      fs.writeFileSync(wfPath, wf);
      fixes.push('Timeout: varsayilan render olcegi 0.4 (+lanczos 1080p) yapildi.');
    }
  }

  // KURAL 2: WebGL / SwiftShader hatasi
  if (/Error creating WebGL context/i.test(logText)) {
    const rPath = path.resolve('engine/render.mjs');
    let src = fs.readFileSync(rPath, 'utf8');
    if (!src.includes('--use-angle=swiftshader')) {
      src = src.replace("'--use-gl=angle',", "'--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',");
      fs.writeFileSync(rPath, src);
      fixes.push('SwiftShader WebGL bayraklari eklendi.');
    }
  }

  // KURAL 3: Gemini 429 hizalama kotasi
  if (/RESOURCE_EXHAUSTED|429/i.test(logText)) {
    const wfPath = path.resolve('.github/workflows/auto-short.yml');
    let wf = fs.readFileSync(wfPath, 'utf8');
    if (!wf.includes('SKIP_GEMINI_ALIGN')) {
      wf = wf.replace('GEMINI_TTS_VOICE: Sadaltager', 'GEMINI_TTS_VOICE: Sadaltager\n          SKIP_GEMINI_ALIGN: "1"');
      fs.writeFileSync(wfPath, wf);
      fixes.push('429 kota korumasi: SKIP_GEMINI_ALIGN=1 aktif edildi.');
    }
  }

  // KURAL 4: Konu havuzu bittiyse otomatik 6 yeni konu ekle
  if (/kullanilmamis konu kalmadi/i.test(logText) && process.env.GEMINI_API_KEY) {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const res = await generateWithFallback(
      ai,
      'Turkce tarih ve bilim paradokslari icin 6 yeni benzersiz Short konusu uret. JSON array: [{"slug":"kebab-case","title":"...","angle":"...","theme":"ottoman|ancient|science|modern","hero_prop":"dome_acoustic_jars|mansion_tree_rails|roman_harbor_sea|captain_map_table|antikythera_gears|science_mechanism","lead_id":"lead","lead_archetype":"ottoman_elder|modern_officer|roman_general|modern_scientist","side_archetype":"ottoman_young|renaissance_genius"}]',
      true
    );
    if (res) {
      const added = JSON.parse(res.text);
      const topicsPath = path.resolve('topics.json');
      const cur = JSON.parse(fs.readFileSync(topicsPath, 'utf8'));
      fs.writeFileSync(topicsPath, JSON.stringify([...cur, ...added], null, 2));
      fixes.push(`topics.json icine ${added.length} yeni konu eklendi.`);
    }
  }

  // KURAL 5: Bilinmeyen QC / runtime hatasi -> AI ile gercek kod yamasi uret, node --check ile dogrula ve uygula
  if (fixes.length === 0 && process.env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      // Hata logunda gecen en ilgili dosyayi bul
      const mentioned = PATCHABLE_FILES.find((f) => logText.includes(path.basename(f))) ||
        (/\[FAIL\]/.test(logText) ? 'engine/src/scene_builder.js' : 'tools/generate_story.mjs');
      const fullPath = path.resolve(mentioned);
      if (fs.existsSync(fullPath)) {
        const fileSrc = fs.readFileSync(fullPath, 'utf8');
        const patchPrompt = `Asagidaki GitHub Actions hata logunu incele ve "${mentioned}" dosyasindaki hatayi duzelten minimal, kesin bir patch uret.
Sadece JSON dondur: {"can_fix": true/false, "reason": "1 cumle", "target": "dosyadaki birebir eski kod blogu", "replacement": "yeni kod blogu"}

HATA LOGU (son kisim):
${logText.slice(-3500)}

DOSYA (${mentioned}):
${fileSrc.slice(0, 14000)}`;

        const res = await generateWithFallback(ai, patchPrompt, true);
        if (res) {
          const patch = JSON.parse(res.text);
          if (patch.can_fix && patch.target && patch.replacement && fileSrc.includes(patch.target)) {
            const patched = fileSrc.replace(patch.target, patch.replacement);
            fs.writeFileSync(fullPath, patched);
            try {
              sh('node', ['--check', fullPath]);
              fixes.push(`AI Hotfix uygulandi (${mentioned}): ${patch.reason}`);
            } catch {
              // Syntax hatasi varsa geri al!
              fs.writeFileSync(fullPath, fileSrc);
              fixes.push(`AI Hotfix syntax kontrolunden gecemedi, geri alindi (${mentioned}).`);
            }
          } else {
            fixes.push(`AI teshis (${mentioned}): ${patch.reason || 'otomatik yama eslesmedi'}`);
          }
        }
      }
    } catch (err) {
      fixes.push(`AI hotfix atlandi: ${err.message}`);
    }
  }

  console.log('Hotfix ozeti:', fixes.length ? fixes.join(' | ') : 'yalnizca yeniden deneme');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
