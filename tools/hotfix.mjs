import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const REPO = process.env.GITHUB_REPOSITORY || 'Kyspai/yumurta-shorts-auto';
const RUN_ID = process.env.FAILED_RUN_ID || process.argv[2];
const CONCLUSION = process.env.FAILED_CONCLUSION || 'failure';

function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', ...opts });
}

function appendLog(entry) {
  const logPath = path.resolve('HOTFIX_LOG.md');
  const prev = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '# Otomatik Hotfix Günlüğü\n\n';
  fs.writeFileSync(logPath, `${prev}- **${new Date().toISOString()}** (Run \`${RUN_ID}\`, \`${CONCLUSION}\`): ${entry}\n`);
}

async function main() {
  if (!RUN_ID) {
    console.log('FAILED_RUN_ID verilmedi, cikiliyor.');
    return;
  }

  let logText = '';
  try {
    logText = sh('gh', ['run', 'view', String(RUN_ID), '--repo', REPO, '--log-failed']).slice(-12000);
  } catch {
    try {
      logText = sh('gh', ['run', 'view', String(RUN_ID), '--repo', REPO, '--log']).slice(-12000);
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
      fixes.push('Timeout nedeniyle varsayilan bulut render olcegi 0.4 (+lanczos 1080p upscale) yapildi.');
    }
  }

  // KURAL 2: WebGL / SwiftShader hatasi
  if (/Error creating WebGL context/i.test(logText)) {
    const rPath = path.resolve('engine/render.mjs');
    let src = fs.readFileSync(rPath, 'utf8');
    if (!src.includes('--use-angle=swiftshader')) {
      src = src.replace("'--use-gl=angle',", "'--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',");
      fs.writeFileSync(rPath, src);
      fixes.push('engine/render.mjs icine SwiftShader WebGL bayraklari eklendi.');
    }
  }

  // KURAL 3: Gemini 429 / hizalama kotasi -> hizalama fallback'i zorunlu kil
  if (/RESOURCE_EXHAUSTED|429/i.test(logText)) {
    const wfPath = path.resolve('.github/workflows/auto-short.yml');
    let wf = fs.readFileSync(wfPath, 'utf8');
    if (!wf.includes('SKIP_GEMINI_ALIGN')) {
      wf = wf.replace('GEMINI_TTS_VOICE: Sadaltager', 'GEMINI_TTS_VOICE: Sadaltager\n          SKIP_GEMINI_ALIGN: "1"');
      fs.writeFileSync(wfPath, wf);
      fixes.push('429 kota korumasi icin SKIP_GEMINI_ALIGN=1 aktif edildi.');
    }
  }

  // KURAL 4: Konu havuzu bittiyse otomatik yeni konular ekle
  if (/kullanilmamis konu kalmadi/i.test(logText) && process.env.GEMINI_API_KEY) {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const res = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [{
        parts: [{
          text: 'Turkce tarih ve bilim paradokslari icin 6 yeni benzersiz Short konusu uret. JSON array: [{"slug":"kebab-case","title":"...","angle":"..."}]'
        }]
      }],
      config: { responseMimeType: 'application/json' }
    });
    const added = JSON.parse(res.text);
    const topicsPath = path.resolve('topics.json');
    const cur = JSON.parse(fs.readFileSync(topicsPath, 'utf8'));
    fs.writeFileSync(topicsPath, JSON.stringify([...cur, ...added], null, 2));
    fixes.push(`topics.json icine ${added.length} yeni konu otomatik eklendi.`);
  }

  // KURAL 5: Bilinmeyen runtime hatasi -> Gemini ile analiz edip HOTFIX_LOG.md'ye yaz
  if (fixes.length === 0 && process.env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const res = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{
          parts: [{
            text: `Asagidaki GitHub Actions hata logunu analiz et ve 1 cumlelik kok sebep + cozum ozeti ver:\n\n${logText.slice(-4000)}`
          }]
        }]
      });
      fixes.push(`Otomatik teshis: ${res.text.trim().replace(/\s+/g, ' ').slice(0, 260)}`);
    } catch {
      fixes.push('Bilinmeyen hata; yeniden deneme tetiklendi.');
    }
  }

  appendLog(fixes.join(' | '));
  console.log('Hotfix ozeti:', fixes.join(' | '));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
