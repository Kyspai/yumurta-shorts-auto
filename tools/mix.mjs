import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import pkg from 'wavefile';
const { WaveFile } = pkg;

const SR = 48000;

function readMono48k(wavPath) {
  const tmp = wavPath + '.48k.wav';
  execFileSync('ffmpeg', ['-y', '-i', wavPath, '-ac', '1', '-ar', String(SR), '-sample_fmt', 's16', tmp], {
    stdio: 'ignore'
  });
  const wf = new WaveFile(fs.readFileSync(tmp));
  fs.unlinkSync(tmp);
  const raw = wf.getSamples(false, Float32Array);
  return Float32Array.from(raw, (v) => v / 32768);
}

function writeMono48k(samples, outPath) {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767)));
  }
  const wf = new WaveFile();
  wf.fromScratch(1, SR, '16', pcm);
  fs.writeFileSync(outPath, wf.toBuffer());
}

// Karplus-Strong Ud (Hicaz makami, D uzeri)
function pluck(buf, startSec, freq, durSec, gain = 0.22) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const p = Math.max(16, Math.round(SR / freq));
  const ring = new Float32Array(p);
  let seed = Math.floor(freq * 131);
  for (let i = 0; i < p; i++) {
    seed = (seed * 16807) % 2147483647;
    ring[i] = (seed / 2147483647) * 2 - 1;
  }
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const idx = i % p;
    const nxt = (i + 1) % p;
    const val = (ring[idx] + ring[nxt]) * 0.4965;
    ring[idx] = val;
    const fade = i > len - 1200 ? (len - i) / 1200 : 1;
    buf[start + i] += val * gain * fade;
  }
}

function drum(buf, startSec, type = 'dum', gain = 0.25) {
  const start = Math.floor(startSec * SR);
  const dur = type === 'dum' ? 0.22 : 0.1;
  const len = Math.floor(dur * SR);
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / SR;
    const env = Math.exp(-t * (type === 'dum' ? 18 : 42));
    const f = type === 'dum' ? 95 * Math.exp(-t * 8) + 48 : 340;
    const sig = Math.sin(2 * Math.PI * f * t) + (type === 'tek' ? (Math.sin(i * 12.9898) * 0.25) : 0);
    buf[start + i] += sig * env * gain;
  }
}

function addCue(buf, cue) {
  const t0 = Math.max(0, cue.t || 0);
  const dur = cue.dur || 0.35;
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  const type = cue.type || 'whoosh';

  for (let i = 0; i < len && start + i < buf.length; i++) {
    const u = i / Math.max(1, len);
    const t = i / SR;
    let s = 0;
    const noise = ((Math.sin(i * 12.9898 + t0 * 78.233) * 43758.5453) % 1) * 2 - 1;

    if (type === 'whoosh' || type === 'rise') {
      const env = Math.sin(Math.PI * u);
      const tone = Math.sin(2 * Math.PI * (type === 'rise' ? 140 + u * 420 : 280 - u * 160) * t);
      s = (noise * 0.45 + tone * 0.35) * env * 0.32;
    } else if (type === 'boom') {
      const env = Math.exp(-t * 14);
      s = Math.sin(2 * Math.PI * (220 * Math.exp(-t * 3) + 170) * t) * env * 0.14;
    } else if (type === 'cut' || type === 'lock') {
      const env = Math.exp(-t * 36);
      s = (Math.sin(2 * Math.PI * 520 * t) * 0.6 + noise * 0.4) * env * 0.35;
    } else if (type === 'shimmer' || type === 'lamps') {
      const env = Math.sin(Math.PI * u);
      s = (Math.sin(2 * Math.PI * 880 * t) + 0.5 * Math.sin(2 * Math.PI * 1320 * t)) * env * 0.16;
    } else if (type === 'pop') {
      const env = Math.exp(-t * 48);
      s = Math.sin(2 * Math.PI * (760 + u * 320) * t) * env * 0.16;
    } else if (type === 'water') {
      const env = Math.sin(Math.PI * u);
      s = (noise * 0.22 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3.5 * t))) * env * 0.45;
    } else if (type === 'gear') {
      const tick = (Math.floor(t * 14) % 2 === 0) ? Math.exp(-((t * 14) % 1) * 28) : 0;
      s = Math.sin(2 * Math.PI * 1180 * t) * tick * 0.22;
    } else if (type === 'paper') {
      const env = Math.sin(Math.PI * u);
      s = noise * env * 0.22 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 18 * t));
    } else {
      const env = Math.sin(Math.PI * u);
      s = noise * env * 0.18;
    }
    buf[start + i] += s;
  }
}

export function mixAudio(storyDir) {
  const voiceWav = path.join(storyDir, 'voice', 'voice.wav');
  const audioDir = path.join(storyDir, 'audio');
  fs.mkdirSync(audioDir, { recursive: true });
  const cuesPath = path.join(audioDir, 'cues.json');
  const cuesData = fs.existsSync(cuesPath) ? JSON.parse(fs.readFileSync(cuesPath, 'utf8')) : { cues: [] };

  const voice = readMono48k(voiceWav);
  const n = voice.length;
  const dur = n / SR;

  const music = new Float32Array(n);
  const sfx = new Float32Array(n);

  // Hikayenin donemine gore 4 farkli muzik makami/temposu (her video ayni muzigi calmaz!)
  const metaPath = path.join(storyDir, 'metadata.json');
  const storyJsPath = path.join(storyDir, 'story.js');
  const storySrc = fs.existsSync(storyJsPath) ? fs.readFileSync(storyJsPath, 'utf8') : '';
  const themeMatch = storySrc.match(/theme["']?\s*:\s*["'](\w+)["']/);
  const theme = themeMatch ? themeMatch[1] : 'ottoman';

  const SCALES = {
    ottoman: { bpm: 100, notes: [293.66, 311.13, 369.99, 311.13, 293.66, 261.63, 233.08, 220.0] }, // D Hicaz
    ancient: { bpm: 92,  notes: [329.63, 349.23, 415.30, 440.00, 392.00, 349.23, 329.63, 293.66] }, // E Phrygian antik lir
    science: { bpm: 112, notes: [261.63, 293.66, 311.13, 349.23, 392.00, 440.00, 392.00, 311.13] }, // C Dorian merakli
    modern:  { bpm: 106, notes: [220.00, 261.63, 329.63, 293.66, 246.94, 293.66, 329.63, 392.00] }  // A Minor sinematik
  };
  const sc = SCALES[theme] || SCALES.ottoman;
  const beat = 60 / sc.bpm;
  let step = 0;
  for (let t = 0; t < dur - 0.2; t += beat * 0.5) {
    const freq = sc.notes[step % sc.notes.length];
    pluck(music, t, freq, beat * 0.85, 0.15);
    step++;
  }

  for (const c of cuesData.cues || []) addCue(sfx, c);
  // Kanca karti (0.05s) ve kesit diyagrami (16.5s) acilisinda hafif dokunsal pop sesi
  addCue(sfx, { t: 0.05, type: 'pop', dur: 0.12 });
  if (dur > 18) addCue(sfx, { t: 16.5, type: 'pop', dur: 0.12 });
  // Konuya ozel mikro-foley (su / disli / harita hisirtisi)
  if (/roman_harbor_sea|science_mechanism/.test(storySrc)) addCue(sfx, { t: 2.0, type: 'water', dur: 2.2 });
  if (/antikythera_gears|astronomy_astrolabe/.test(storySrc)) addCue(sfx, { t: 2.0, type: 'gear', dur: 2.0 });
  if (/captain_map_table/.test(storySrc)) addCue(sfx, { t: 2.0, type: 'paper', dur: 1.4 });

  // Plot-twist oncesi 0.8 sn sessizlik dramasi (muzik tamamen kesilir -> merak vakumu)
  const dropCue = (cuesData.cues || []).find((c) => c.type === 'boom');
  const dropStart = dropCue ? Math.max(0, dropCue.t - 0.85) : -10;
  const dropEnd = dropCue ? dropCue.t : -10;

  // Konusma zarfiyla %50 ducking; hafif ud (~-21 dB), sfx (~-15 dB)
  const mixed = new Float32Array(n);
  let env = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const v = Math.abs(voice[i]);
    env = env * 0.996 + v * 0.004;
    const silenceDrop = t >= dropStart && t <= dropEnd ? 0.0 : 1.0;
    const duck = (env > 0.025 ? 0.45 : 1.0) * silenceDrop;
    mixed[i] = voice[i] * 0.98 + music[i] * 0.08 * duck + sfx[i] * 0.14;
  }

  const musicWav = path.join(audioDir, 'music.wav');
  const sfxWav = path.join(audioDir, 'sfx.wav');
  const rawMix = path.join(audioDir, 'mix_raw.wav');
  const mixWav = path.join(audioDir, 'mix.wav');

  writeMono48k(music, musicWav);
  writeMono48k(sfx, sfxWav);
  writeMono48k(mixed, rawMix);

  // Alt frekans bass temizligi (highpass) + loudnorm -14 LUFS / TP -2.3 / LRA 11
  execFileSync(
    'ffmpeg',
    [
      '-y', '-i', rawMix,
      '-af', 'highpass=f=110,loudnorm=I=-14:TP=-2.3:LRA=11',
      '-ar', '48000', '-ac', '1',
      mixWav
    ],
    { stdio: 'ignore' }
  );
  fs.unlinkSync(rawMix);
  console.log(`Miks hazir (-14 LUFS): ${mixWav}`);
  return mixWav;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const storyDir = process.argv[2];
  if (!storyDir) {
    console.error('Kullanim: node tools/mix.mjs <stories/ad>');
    process.exit(1);
  }
  mixAudio(path.resolve(storyDir));
}
