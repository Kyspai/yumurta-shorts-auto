import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const VOICE_NAME = process.env.GEMINI_TTS_VOICE || 'Sadaltager';
const TTS_MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';

function pcmToWav(pcmBuf, sampleRate = 24000, channels = 1, bitDepth = 16) {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]);
}

function generateMockVoice(scriptText, outWav) {
  const words = scriptText.trim().split(/\s+/).filter(Boolean);
  const dur = Math.max(32, Math.min(44, words.length / 2.6));
  const sr = 24000;
  const n = Math.floor(dur * sr);
  const pcm = Buffer.alloc(n * 2);
  const wordDur = dur / Math.max(1, words.length);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const local = (t % wordDur) / wordDur;
    const env = local < 0.78 ? Math.sin((local / 0.78) * Math.PI) : 0;
    const f0 = 135 + 24 * Math.sin(t * 2.7);
    const sig =
      (0.55 * Math.sin(2 * Math.PI * f0 * t) +
        0.28 * Math.sin(2 * Math.PI * f0 * 2.01 * t) +
        0.12 * Math.sin(2 * Math.PI * f0 * 3.02 * t)) *
      env *
      0.38;
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sig * 32767))), i * 2);
  }
  fs.writeFileSync(outWav, pcmToWav(pcm, sr, 1, 16));
  console.log(`[MOCK TTS] Test sesi uretildi (${dur.toFixed(2)}s, ${words.length} kelime): ${outWav}`);
}

export async function synthesizeVoice(storyDir, { mock = false } = {}) {
  const voiceDir = path.join(storyDir, 'voice');
  const scriptPath = path.join(voiceDir, 'script.txt');
  const hamWav = path.join(voiceDir, 'ham.wav');

  if (!fs.existsSync(scriptPath)) {
    throw new Error(`script.txt bulunamadi: ${scriptPath}`);
  }
  const scriptText = fs.readFileSync(scriptPath, 'utf8').trim();

  if (mock || !process.env.GEMINI_API_KEY) {
    if (!mock) {
      console.warn('GEMINI_API_KEY tanimli degil; yerel test icin --mock ses uretiliyor.');
    }
    generateMockVoice(scriptText, hamWav);
    return hamWav;
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Asagidaki Turkce kisa hikaye metnini tek bir anlatıcı sesiyle ama ASLA monoton olmadan; cok enerjik, merak uyandiran, duygulu ve sinematik bir hikaye anlaticisi gibi seslendir.
- Ilk cumleye cok vurucu ve sasirtici bir tonla gir.
- "Bakın," kelimelerinde sesi hafifce one cikarip dinleyiciyi icine cek.
- Tirnak icindeki alayci repligi hafif gulumsiyerek ve alayci bir tonla canlandir.
- Gercek sirri aciklarken heyecanini ve temposunu yukselt.
- Son cumleyi basa baglanacak sekilde merakli ve havada bitir.
Yalnizca metni oku, baska hicbir sey ekleme:\n\n${scriptText}`;

  let response = null;
  let lastErr = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      response = await ai.models.generateContent({
        model: TTS_MODEL,
        contents: [{ parts: [{ text: prompt }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: VOICE_NAME }
            }
          }
        }
      });
      break;
    } catch (err) {
      lastErr = err;
      const waitMs = attempt * 5000;
      console.warn(`[tts_gemini] deneme ${attempt} basarisiz (${err.status || err.message}), ${waitMs}ms bekleniyor...`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  if (!response) throw lastErr || new Error('Gemini TTS 4 denemede basarisiz oldu.');

  const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) throw new Error('Gemini TTS ses verisi dondurmedi.');

  const rawBuf = Buffer.from(part.inlineData.data, 'base64');
  const mime = part.inlineData.mimeType || 'audio/L16;rate=24000';

  if (mime.includes('wav')) {
    fs.writeFileSync(hamWav, rawBuf);
  } else if (mime.includes('L16') || mime.includes('pcm')) {
    const rateMatch = mime.match(/rate=(\d+)/);
    const rate = rateMatch ? Number(rateMatch[1]) : 24000;
    fs.writeFileSync(hamWav, pcmToWav(rawBuf, rate, 1, 16));
  } else {
    const tmp = path.join(voiceDir, 'ham.raw');
    fs.writeFileSync(tmp, rawBuf);
    execFileSync('ffmpeg', ['-y', '-i', tmp, '-ar', '24000', '-ac', '1', hamWav], { stdio: 'ignore' });
    fs.unlinkSync(tmp);
  }

  console.log(`Gemini TTS (${VOICE_NAME}) tamamlandi: ${hamWav}`);
  return hamWav;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const story = process.argv[2];
  const mock = process.argv.includes('--mock');
  if (!story) {
    console.error('Kullanim: node tools/tts_gemini.mjs <storyDir> [--mock]');
    process.exit(1);
  }
  await synthesizeVoice(path.resolve(story), { mock });
}
