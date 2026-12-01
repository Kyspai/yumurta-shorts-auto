import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import pkg from 'wavefile';
const { WaveFile } = pkg;

function readMonoFloat(wavPath) {
  const tmp = wavPath + '.pcm.wav';
  execFileSync('ffmpeg', ['-y', '-i', wavPath, '-ac', '1', '-ar', '24000', '-sample_fmt', 's16', tmp], {
    stdio: 'ignore'
  });
  const wf = new WaveFile(fs.readFileSync(tmp));
  fs.unlinkSync(tmp);
  const raw = wf.getSamples(false, Float32Array);
  const samples = Float32Array.from(raw, (v) => v / 32768);
  return { samples, sr: 24000 };
}

function writeMonoWav(samples, sr, outPath) {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767)));
  }
  const wf = new WaveFile();
  wf.fromScratch(1, sr, '16', pcm);
  fs.writeFileSync(outPath, wf.toBuffer());
}

export function trimSilenceAndSpeed(hamWav, scriptPath, outWav, targetWps = 2.62) {
  const { samples, sr } = readMonoFloat(hamWav);
  const script = fs.readFileSync(scriptPath, 'utf8').trim();
  const words = script.split(/\s+/).filter(Boolean);

  // 10 ms pencerelerle RMS hesapla
  const win = Math.round(sr * 0.01);
  const nWin = Math.floor(samples.length / win);
  const rms = new Float32Array(nWin);
  for (let i = 0; i < nWin; i++) {
    let sum = 0;
    const off = i * win;
    for (let k = 0; k < win; k++) sum += samples[off + k] * samples[off + k];
    rms[i] = Math.sqrt(sum / win);
  }
  const sorted = Array.from(rms).sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0.1;
  const thresh = p95 * 0.01; // -40 dB alti

  // Konusma ve sessizlik araliklarini bul
  const segs = [];
  let inSpeech = false;
  let start = 0;
  for (let i = 0; i < nWin; i++) {
    const sp = rms[i] > thresh;
    if (sp !== inSpeech) {
      if (i > start) segs.push({ speech: inSpeech, a: start * win, b: i * win });
      inSpeech = sp;
      start = i;
    }
  }
  if (nWin > start) segs.push({ speech: inSpeech, a: start * win, b: samples.length });

  // Bosluk kisaltma + 8 ms crossfade
  const xf = Math.round(sr * 0.008);
  const chunks = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.speech) {
      chunks.push(samples.subarray(s.a, s.b));
    } else {
      const dur = (s.b - s.a) / sr;
      let cap = 0.09;
      if (i === 0) cap = 0.02; // ilk kelime 0.0 sn hedefi
      else if (i === segs.length - 1) cap = 0.06; // kesintisiz seamless loop kuyrugu
      else if (dur > 0.35) cap = 0.20;
      else if (dur > 0.18) cap = 0.13;
      const keep = Math.min(s.b - s.a, Math.round(cap * sr));
      chunks.push(samples.subarray(s.a, s.a + keep));
    }
  }

  let totalLen = chunks.reduce((a, c) => a + c.length, 0);
  const joined = new Float32Array(Math.max(1, totalLen));
  let pos = 0;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    if (i > 0 && pos >= xf && c.length >= xf) {
      for (let k = 0; k < xf; k++) {
        const w = k / xf;
        joined[pos - xf + k] = joined[pos - xf + k] * (1 - w) + c[k] * w;
      }
      joined.set(c.subarray(xf), pos);
      pos += c.length - xf;
    } else {
      joined.set(c, pos);
      pos += c.length;
    }
  }
  const trimmed = joined.subarray(0, pos);
  const trimmedDur = trimmed.length / sr;
  const rawWps = words.length / Math.max(1, trimmedDur);
  let tempo = targetWps / Math.max(0.5, rawWps);
  tempo = Math.max(0.95, Math.min(1.42, tempo));

  const tmpTrim = outWav + '.trim.wav';
  writeMonoWav(trimmed, sr, tmpTrim);
  execFileSync(
    'ffmpeg',
    ['-y', '-i', tmpTrim, '-filter:a', `atempo=${tempo.toFixed(4)}`, '-ar', '48000', '-ac', '1', outWav],
    { stdio: 'ignore' }
  );
  fs.unlinkSync(tmpTrim);

  const finalDur = trimmedDur / tempo;
  const finalWps = words.length / Math.max(0.1, finalDur);
  console.log(
    `bosluk_kes: ham ${(samples.length / sr).toFixed(2)}s -> kirpilmis ${trimmedDur.toFixed(2)}s -> x${tempo.toFixed(2)} = ${finalDur.toFixed(2)}s (${finalWps.toFixed(2)} kelime/sn)`
  );
  return { rawDur: samples.length / sr, trimmedDur, finalDur, tempo, wps: finalWps };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const [hamWav, scriptPath, outWav, targetWps] = process.argv.slice(2);
  if (!hamWav || !scriptPath || !outWav) {
    console.error('Kullanim: node tools/bosluk_kes.mjs <ham.wav> <script.txt> <voice.wav> [targetWps]');
    process.exit(1);
  }
  trimSilenceAndSpeed(hamWav, scriptPath, outWav, targetWps ? Number(targetWps) : 2.62);
}
