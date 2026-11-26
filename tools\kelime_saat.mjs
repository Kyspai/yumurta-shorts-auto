import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

function getWavDuration(wavPath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', wavPath],
    { encoding: 'utf8' }
  );
  return Number(out.trim()) || 38;
}

function syllableCountTr(word) {
  const m = word.toLocaleLowerCase('tr-TR').match(/[aeıioöuü]/g);
  return Math.max(1, m ? m.length : 1);
}

function fallbackAlign(scriptText, dur) {
  const words = scriptText.trim().split(/\s+/).filter(Boolean);
  const weights = words.map((w) => {
    let wt = syllableCountTr(w) + 0.35;
    if (/[.!?]$/.test(w)) wt += 1.4;
    else if (/[,;:]$/.test(w)) wt += 0.7;
    return wt;
  });
  const totalW = weights.reduce((a, b) => a + b, 0);
  const speakDur = Math.max(1, dur - 0.28);
  let cur = 0.0;
  return words.map((word, idx) => {
    const seg = (weights[idx] / totalW) * speakDur;
    const pause = /[.!?]$/.test(word) ? 0.14 : /[,;:]$/.test(word) ? 0.07 : 0.02;
    const start = Number(cur.toFixed(3));
    const end = Number(Math.max(start + 0.08, cur + seg - pause).toFixed(3));
    cur += seg;
    return { word, start, end };
  });
}

export async function extractWordTimings(wavPath, scriptPath, outJson) {
  const scriptText = fs.readFileSync(scriptPath, 'utf8').trim();
  const origWords = scriptText.split(/\s+/).filter(Boolean);
  const dur = getWavDuration(wavPath);

  let aligned = null;
  let heardRatio = 1.0;

  if (process.env.GEMINI_API_KEY && !process.env.SKIP_GEMINI_ALIGN) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const b64 = fs.readFileSync(wavPath).toString('base64');
      const res = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            parts: [
              { inlineData: { mimeType: 'audio/wav', data: b64 } },
              {
                text: `Bu Turkce ses dosyasini asagidaki metinle kelime kelime hizala. Metindeki yazimi ve noktalama isaretlerini AYNEN koru. Sadece JSON dondur: {"heard_count": <int>, "words": [{"word": "...", "start": 0.00, "end": 0.25}]}\n\nMetin:\n${scriptText}`
              }
            ]
          }
        ],
        config: { responseMimeType: 'application/json' }
      });
      const parsed = JSON.parse(res.text);
      if (Array.isArray(parsed.words) && parsed.words.length >= origWords.length * 0.85) {
        aligned = parsed.words.map((w, i) => ({
          word: origWords[i] || w.word,
          start: Number(Math.max(0, w.start).toFixed(3)),
          end: Number(Math.min(dur, Math.max(w.start + 0.06, w.end)).toFixed(3))
        }));
        heardRatio = Math.min(1, (parsed.heard_count || origWords.length) / origWords.length);
      }
    } catch (err) {
      console.warn('Gemini hizalama basarisiz, hece tabanli hizalamaya geciliyor:', err.message);
    }
  }

  if (!aligned) {
    aligned = fallbackAlign(scriptText, dur);
  }
  // Ilk kelime 0.0 sn kurali
  if (aligned.length && aligned[0].start > 0.08) {
    aligned[0].start = 0.0;
  }

  fs.writeFileSync(outJson, JSON.stringify(aligned, null, 2));
  console.log(
    `kelime_saat: ${aligned.length} kelime, sure ${dur.toFixed(2)}s, heard exactly: ${Math.round(heardRatio * origWords.length)} / ${origWords.length}`
  );
  return { words: aligned, dur, heardRatio };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const [wavPath, scriptPath, outJson] = process.argv.slice(2);
  if (!wavPath || !scriptPath || !outJson) {
    console.error('Kullanim: node tools/kelime_saat.mjs <voice.wav> <script.txt> <words.json>');
    process.exit(1);
  }
  await extractWordTimings(wavPath, scriptPath, outJson);
}
