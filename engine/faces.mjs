import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { startServer } from './serve.mjs';
import { findChrome } from './chrome.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export async function renderCharacterSheets(storySlug) {
  const storyDir = path.join(ROOT, 'stories', storySlug);
  const outDir = path.join(storyDir, 'out', 'characters');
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
      '--ignore-gpu-blocklist'
    ]
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 768, height: 1184, deviceScaleFactor: 1 });
    await page.goto(`${url}/?story=${encodeURIComponent(storySlug)}&scale=0.5`, {
      waitUntil: 'networkidle0',
      timeout: 60000
    });
    await page.waitForFunction(() => window.__READY__ === true, { timeout: 60000 });

    // Sahnedeki tum Toon karakter tuvalini ve ozelliklerini disari aktar
    const exported = await page.evaluate(() => {
      window.render(0.5);
      const out = [];
      const cast = window.__CAST__ || {};
      for (const [id, toon] of Object.entries(cast)) {
        if (!toon || !toon.canvas) continue;
        toon.draw({ expr: 'neutral', look: 0, lookY: 0, blink: 0, mouth: 0, lit: 1 });
        out.push({
          id,
          spec: toon.spec,
          dataUrl: toon.canvas.toDataURL('image/png')
        });
      }
      return out;
    });

    const manifest = [];
    for (const item of exported) {
      const b64 = item.dataUrl.replace(/^data:image\/png;base64,/, '');
      const pngPath = path.join(outDir, `${item.id}.png`);
      fs.writeFileSync(pngPath, Buffer.from(b64, 'base64'));
      manifest.push({ id: item.id, file: pngPath, spec: item.spec });
      console.log(`Karakter karti cikarildi: ${pngPath}`);
    }

    const manPath = path.join(outDir, 'manifest.json');
    fs.writeFileSync(manPath, JSON.stringify(manifest, null, 2));
    return manifest;
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const slug = process.argv[2];
  if (!slug) {
    console.error('Kullanim: node engine/faces.mjs <story>');
    process.exit(1);
  }
  await renderCharacterSheets(slug);
}
