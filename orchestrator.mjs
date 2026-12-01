import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateStoryFromTopic } from './tools/generate_story.mjs';
import { synthesizeVoice } from './tools/tts_gemini.mjs';
import { trimSilenceAndSpeed } from './tools/bosluk_kes.mjs';
import { extractWordTimings } from './tools/kelime_saat.mjs';
import { buildLipEnvelope } from './tools/zarf.mjs';
import { mixAudio } from './tools/mix.mjs';
import { runQC } from './qa/qc.mjs';
import { applyAutoFixes } from './qa/autofix.mjs';
import { renderCharacterSheets } from './engine/faces.mjs';
import { runCharacterQC } from './qa/character_qc.mjs';
import { publishAll } from './publish/publish.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

function parseArgs(argv) {
  const opts = {
    story: null,
    topic: null,
    scale: 1,
    upscale: false,
    maxRetries: 3,
    publish: false,
    mockTts: false
  };
  for (const a of argv) {
    if (a.startsWith('--story=')) opts.story = a.split('=')[1];
    else if (a.startsWith('--topic=')) opts.topic = a.split('=')[1];
    else if (a.startsWith('--scale=')) opts.scale = Number(a.split('=')[1]);
    else if (a === '--upscale') opts.upscale = true;
    else if (a.startsWith('--retries=')) opts.maxRetries = Number(a.split('=')[1]);
    else if (a === '--publish') opts.publish = true;
    else if (a === '--mock-tts') opts.mockTts = true;
  }
  return opts;
}

function runRender(args) {
  execFileSync('node', [path.join(ROOT, 'engine', 'render.mjs'), ...args], {
    cwd: ROOT,
    stdio: 'inherit'
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  // 1) Hikaye sec veya uret
  let slug = opts.story;
  let storyDir;
  if (slug) {
    storyDir = path.join(ROOT, 'stories', slug);
  } else {
    const gen = await generateStoryFromTopic(ROOT, opts.topic);
    slug = gen.slug;
    storyDir = gen.storyDir;
  }

  console.log(`\n>>> PIPELINE BASLADI: ${slug} (scale=${opts.scale}, publish=${opts.publish})`);

  // 2) Ses & Zamanlama
  const voiceDir = path.join(storyDir, 'voice');
  const scriptTxt = path.join(voiceDir, 'script.txt');
  const hamWav = path.join(voiceDir, 'ham.wav');
  const voiceWav = path.join(voiceDir, 'voice.wav');
  const wordsJson = path.join(voiceDir, 'words.json');
  const envJson = path.join(voiceDir, 'env.json');

  if (!fs.existsSync(hamWav)) {
    await synthesizeVoice(storyDir, { mock: opts.mockTts });
  }
  trimSilenceAndSpeed(hamWav, scriptTxt, voiceWav, 2.62);
  await extractWordTimings(voiceWav, scriptTxt, wordsJson);
  buildLipEnvelope(voiceWav, envJson, 30);

  // 3) Karakter & Kiyafet QC Kapisi (hata varsa video render edilmeden yakalanir)
  await renderCharacterSheets(slug);
  const charRep = await runCharacterQC(storyDir);
  if (!charRep.passed) {
    throw new Error(`KARAKTER/KIYAFET QC BASARISIZ (${slug})! Tasarim hatasi duzeltilmeden render alinmayacak.`);
  }

  // 4) Cues & Miks
  runRender([slug, '--cues']);
  mixAudio(storyDir);

  // 4) Render -> QC -> AutoFix dongusu
  let report = null;
  for (let attempt = 1; attempt <= opts.maxRetries; attempt++) {
    console.log(`\n--- RENDER + QC DENEME ${attempt}/${opts.maxRetries} ---`);
    runRender([slug, `--scale=${opts.scale}`, '--stills=0.5,4.5,12,22,33']);
    runRender([slug, `--scale=${opts.scale}`, ...(opts.upscale ? ['--upscale'] : [])]);

    report = await runQC(storyDir, { scale: opts.upscale ? 1 : opts.scale });
    if (report.passed) {
      console.log(`\nQC BASARILI (${report.score})! Yayina hazir.`);
      break;
    }

    if (attempt < opts.maxRetries) {
      console.log(`QC hatalari tespit edildi (${report.failed.length} adet), otomatik duzeltme uygulaniyor...`);
      await applyAutoFixes(storyDir, report);
    } else {
      console.error(`\nQC ${opts.maxRetries} denemede gecemedi. Video YUKLENMEYECEK.`);
      process.exit(2);
    }
  }

  // 5) Yalnizca QC gectiyse yayinla
  if (opts.publish) {
    await publishAll(storyDir);
    const usedPath = path.join(ROOT, 'used_topics.json');
    const used = fs.existsSync(usedPath) ? JSON.parse(fs.readFileSync(usedPath, 'utf8')) : [];
    if (!used.includes(slug)) {
      used.push(slug);
      fs.writeFileSync(usedPath, JSON.stringify(used, null, 2));
    }
  } else {
    console.log(`--publish verilmedigi icin yayinlama atlandi. Cikti: stories/${slug}/out/${slug}.mp4`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
