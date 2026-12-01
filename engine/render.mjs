import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { startServer } from './serve.mjs';
import { findChrome } from './chrome.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = { story: null, scale: 1, upscale: false, stills: null, from: null, to: null, cues: false };
  for (const a of argv) {
    if (!a.startsWith('--') && !args.story) args.story = a;
    else if (a.startsWith('--scale=')) args.scale = Number(a.split('=')[1]);
    else if (a === '--upscale') args.upscale = true;
    else if (a.startsWith('--stills=')) args.stills = a.split('=')[1].split(',').map(Number);
    else if (a.startsWith('--from=')) args.from = Number(a.split('=')[1]);
    else if (a.startsWith('--to=')) args.to = Number(a.split('=')[1]);
    else if (a === '--cues') args.cues = true;
  }
  if (!args.story) {
    console.error('Kullanim: node engine/render.mjs <story> [--scale=0.5] [--upscale] [--stills=0.5,6,12] [--cues]');
    process.exit(1);
  }
  return args;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const storyDir = path.join(ROOT, 'stories', opts.story);
  const outDir = path.join(storyDir, 'out');
  fs.mkdirSync(outDir, { recursive: true });

  const { server, url } = await startServer(0);
  const chromePath = findChrome();

  const isCI = Boolean(process.env.CI || process.platform === 'linux');
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-gl=angle',
      ...(isCI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage'
    ]
  });

  try {
    const page = await browser.newPage();
    const W = Math.round(1080 * opts.scale);
    const H = Math.round(1920 * opts.scale);
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });

    page.on('pageerror', (e) => console.error('[PAGE ERROR]', e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') console.error('[CONSOLE ERROR]', m.text());
    });

    await page.goto(`${url}/?story=${encodeURIComponent(opts.story)}&scale=${opts.scale}`, {
      waitUntil: 'networkidle0',
      timeout: 60000
    });
    await page.waitForFunction(() => window.__READY__ === true, { timeout: 60000 });
    const meta = await page.evaluate(() => window.__META__);

    if (opts.cues) {
      const audioDir = path.join(storyDir, 'audio');
      fs.mkdirSync(audioDir, { recursive: true });
      const cuesPath = path.join(audioDir, 'cues.json');
      fs.writeFileSync(cuesPath, JSON.stringify({ dur: meta.dur, fps: meta.fps, cues: meta.cues }, null, 2));
      console.log(`Cues yazildi: ${cuesPath} (${meta.cues.length} adet)`);
      return;
    }

    if (opts.stills) {
      const stillDir = path.join(outDir, 'stills');
      fs.mkdirSync(stillDir, { recursive: true });
      for (const t of opts.stills) {
        await page.evaluate((ts) => window.render(ts), t);
        const file = path.join(stillDir, `t_${t.toFixed(2).replace('.', '_')}.png`);
        await page.screenshot({ path: file, type: 'png' });
        console.log(`Still kaydedildi: ${file}`);
      }
      return;
    }

    const fps = meta.fps || 30;
    const tFrom = opts.from ?? 0;
    const tTo = opts.to ?? meta.dur;
    const fStart = Math.floor(tFrom * fps);
    const fEnd = Math.ceil(tTo * fps);
    const total = fEnd - fStart;

    const mixPath = path.join(storyDir, 'audio', 'mix.wav');
    const voicePath = path.join(storyDir, 'voice', 'voice.wav');
    const audioIn = fs.existsSync(mixPath) ? mixPath : fs.existsSync(voicePath) ? voicePath : null;
    const outMp4 = path.join(outDir, `${opts.story}.mp4`);

    const ffArgs = [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', String(fps),
      '-i', 'pipe:0'
    ];
    if (audioIn) {
      ffArgs.push('-ss', String(tFrom), '-i', audioIn, '-map', '0:v:0', '-map', '1:a:0', '-shortest');
    }
    if (opts.upscale && opts.scale < 1) {
      ffArgs.push('-vf', 'scale=1080:1920:flags=lanczos');
    }
    ffArgs.push(
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '16',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart'
    );
    if (audioIn) {
      ffArgs.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000');
    }
    ffArgs.push(outMp4);

    const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
    const ffDone = new Promise((resolve, reject) => {
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}`))));
      ff.on('error', reject);
    });

    const t0 = Date.now();
    for (let f = fStart; f < fEnd; f++) {
      const t = f / fps;
      await page.evaluate((ts) => window.render(ts), t);
      const buf = await page.screenshot({ type: 'jpeg', quality: 96 });
      if (!ff.stdin.write(buf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      const done = f - fStart + 1;
      if (done % 60 === 0 || done === total) {
        const sec = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`Render: ${done}/${total} kare (${Math.round((done / total) * 100)}%) - ${sec}s`);
      }
    }
    ff.stdin.end();
    await ffDone;
    console.log(`Video hazir: ${outMp4}`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
