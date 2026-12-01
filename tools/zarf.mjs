import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import pkg from 'wavefile';
const { WaveFile } = pkg;

export function buildLipEnvelope(wavPath, outJson, fps = 30) {
  const tmp = wavPath + '.env.wav';
  execFileSync('ffmpeg', ['-y', '-i', wavPath, '-ac', '1', '-ar', '24000', '-sample_fmt', 's16', tmp], {
    stdio: 'ignore'
  });
  const wf = new WaveFile(fs.readFileSync(tmp));
  fs.unlinkSync(tmp);
  const rawSamples = wf.getSamples(false, Float32Array);
  const samples = Float32Array.from(rawSamples, (v) => v / 32768);
  const sr = 24000;
  const frameLen = Math.round(sr / fps);
  const nFrames = Math.ceil(samples.length / frameLen);
  const raw = new Float32Array(nFrames);
  let maxVal = 1e-6;

  for (let f = 0; f < nFrames; f++) {
    const a = f * frameLen;
    const b = Math.min(samples.length, a + frameLen);
    let sum = 0;
    for (let i = a; i < b; i++) sum += samples[i] * samples[i];
    const r = Math.sqrt(sum / Math.max(1, b - a));
    raw[f] = r;
    if (r > maxVal) maxVal = r;
  }

  const env = Array.from(raw, (v) => Number(Math.min(1, v / (maxVal * 0.72)).toFixed(3)));
  fs.writeFileSync(outJson, JSON.stringify(env));
  console.log(`zarf: ${env.length} kare (${(env.length / fps).toFixed(2)}s) -> ${outJson}`);
  return env;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const [wavPath, outJson] = process.argv.slice(2);
  if (!wavPath || !outJson) {
    console.error('Kullanim: node tools/zarf.mjs <voice.wav> <env.json>');
    process.exit(1);
  }
  buildLipEnvelope(wavPath, outJson, 30);
}
