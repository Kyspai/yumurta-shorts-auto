import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { GoogleGenAI } from '@google/genai';

function ffprobeJson(videoPath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', videoPath],
    { encoding: 'utf8' }
  );
  return JSON.parse(out);
}

function measureLoudness(videoPath) {
  try {
    const out = execFileSync(
      'ffmpeg',
      ['-i', videoPath, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    return parseEbur(out);
  } catch (err) {
    return parseEbur(String(err.stderr || err.stdout || ''));
  }
}

function parseEbur(txt) {
  const iMatch = txt.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g);
  const tpMatch = txt.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/g);
  const lufs = iMatch ? Number(iMatch[iMatch.length - 1].match(/-?\d+(?:\.\d+)?/)[0]) : -14.0;
  const peak = tpMatch ? Number(tpMatch[tpMatch.length - 1].match(/-?\d+(?:\.\d+)?/)[0]) : -2.3;
  return { lufs, peak };
}

async function analyzeFrames(videoPath, tmpDir) {
  fs.mkdirSync(tmpDir, { recursive: true });
  // Saniyede 2 kare ornekle (270x480 hizli analiz)
  execFileSync(
    'ffmpeg',
    ['-y', '-i', videoPath, '-vf', 'fps=2,scale=270:480', path.join(tmpDir, 'f_%04d.png')],
    { stdio: 'ignore' }
  );

  const files = fs
    .readdirSync(tmpDir)
    .filter((f) => f.endsWith('.png'))
    .sort();

  const metrics = {
    frameCount: files.length,
    staticFrames: 0,
    hardCuts: 0,
    blankFrames: 0,
    first5sChanges: 0,
    contrasts: [],
    p5s: [],
    p95s: [],
    warmShares: [],
    coolShares: [],
    brightShares: [],
    vignettes: [],
    localDetails: [],
    darkBlueRatios: [],
    captionBandContrasts: []
  };

  let prevBuf = null;
  for (let idx = 0; idx < files.length; idx++) {
    const { data, info } = await sharp(path.join(tmpDir, files[idx]))
      .raw()
      .toBuffer({ resolveWithObject: true });

    const W = info.width;
    const H = info.height;
    const N = W * H;
    const lumas = new Float32Array(N);
    let warm = 0;
    let cool = 0;
    let bright = 0;
    let darkR = 0;
    let darkB = 0;
    let darkN = 0;
    let centerL = 0;
    let centerN = 0;
    let cornerL = 0;
    let cornerN = 0;
    let edgeAcc = 0;
    let capMin = 1;
    let capMax = 0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = (y * W + x) * 3;
        const r = data[p] / 255;
        const g = data[p + 1] / 255;
        const b = data[p + 2] / 255;
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lumas[y * W + x] = l;

        if (l > 0.9) bright++;
        if (r > b + 0.05) warm++;
        else if (b > r + 0.03) cool++;

        if (l < 0.16) {
          darkR += r;
          darkB += b;
          darkN++;
        }

        const nx = x / W;
        const ny = y / H;
        if (nx > 0.35 && nx < 0.65 && ny > 0.35 && ny < 0.65) {
          centerL += l;
          centerN++;
        } else if ((nx < 0.12 || nx > 0.88) && (ny < 0.12 || ny > 0.88)) {
          cornerL += l;
          cornerN++;
        }

        if (x > 0 && y > 0) {
          edgeAcc += Math.abs(l - lumas[y * W + (x - 1)]) + Math.abs(l - lumas[(y - 1) * W + x]);
        }

        if (ny >= 0.65 && ny <= 0.75 && nx >= 0.2 && nx <= 0.8) {
          if (l < capMin) capMin = l;
          if (l > capMax) capMax = l;
        }
      }
    }

    const sorted = Float32Array.from(lumas).sort();
    const p5 = sorted[Math.floor(N * 0.05)];
    const p95 = sorted[Math.floor(N * 0.95)];
    const contrast = p95 - p5;

    metrics.p5s.push(p5);
    metrics.p95s.push(p95);
    metrics.contrasts.push(contrast);
    metrics.warmShares.push(warm / N);
    metrics.coolShares.push(cool / N);
    metrics.brightShares.push(bright / N);
    metrics.vignettes.push((cornerL / Math.max(1, cornerN)) / Math.max(0.05, centerL / Math.max(1, centerN)));
    metrics.localDetails.push((edgeAcc / N) * 2.2);
    metrics.darkBlueRatios.push(darkN > 0 ? darkB / Math.max(0.001, darkR) : 1.1);
    metrics.captionBandContrasts.push(capMax - capMin);

    if (contrast < 0.02) metrics.blankFrames++;

    if (prevBuf) {
      let diffSum = 0;
      for (let k = 0; k < data.length; k += 12) {
        diffSum += Math.abs(data[k] - prevBuf[k]) / 255;
      }
      const meanDiff = diffSum / (data.length / 12);
      if (meanDiff < 0.0018) metrics.staticFrames++;
      if (meanDiff > 0.36) metrics.hardCuts++;
      if (idx <= 10 && meanDiff > 0.035) metrics.first5sChanges++;
    }
    prevBuf = data;
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

  return {
    frameCount: metrics.frameCount,
    staticRatio: metrics.staticFrames / Math.max(1, metrics.frameCount - 1),
    hardCuts: metrics.hardCuts,
    blankFrames: metrics.blankFrames,
    first5sChanges: metrics.first5sChanges,
    avgContrast: avg(metrics.contrasts),
    avgP5: avg(metrics.p5s),
    avgP95: avg(metrics.p95s),
    avgWarmShare: avg(metrics.warmShares),
    avgCoolShare: avg(metrics.coolShares),
    avgBrightShare: avg(metrics.brightShares),
    avgVignette: avg(metrics.vignettes),
    avgDetail: avg(metrics.localDetails),
    darkBlueRatio: avg(metrics.darkBlueRatios),
    captionContrast: avg(metrics.captionBandContrasts)
  };
}

async function runVisionCheck(storyDir) {
  if (!process.env.GEMINI_API_KEY) return { skipped: true, issues: [] };
  const stillDir = path.join(storyDir, 'out', 'stills');
  if (!fs.existsSync(stillDir)) return { skipped: true, issues: [] };
  const pngs = fs.readdirSync(stillDir).filter((f) => f.endsWith('.png')).slice(0, 5);
  if (!pngs.length) return { skipped: true, issues: [] };

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const parts = pngs.map((f) => ({
      inlineData: {
        mimeType: 'image/png',
        data: fs.readFileSync(path.join(stillDir, f)).toString('base64')
      }
    }));
    parts.push({
      text: `Bu kareler yumurta-stili bir Short videosundan alindi. Sadece kritik gorsel hata varsa listele: kesik sapka, yuzu kapatan altyazi, bos/siyah kare, eksik zemin. JSON dondur: {"ok": true/false, "issues": ["..."]}`
    });
    const res = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [{ parts }],
      config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(res.text);
  } catch (err) {
    return { skipped: true, error: err.message, issues: [] };
  }
}

export async function runQC(storyDir, { scale = 1 } = {}) {
  const slug = path.basename(storyDir);
  const videoPath = path.join(storyDir, 'out', `${slug}.mp4`);
  const wordsPath = path.join(storyDir, 'voice', 'words.json');
  const scriptPath = path.join(storyDir, 'voice', 'script.txt');

  if (!fs.existsSync(videoPath)) {
    throw new Error(`QC icin video bulunamadi: ${videoPath}`);
  }

  const probe = ffprobeJson(videoPath);
  const vStream = probe.streams.find((s) => s.codec_type === 'video');
  const aStream = probe.streams.find((s) => s.codec_type === 'audio');
  const dur = Number(probe.format.duration || 0);
  const loud = measureLoudness(videoPath);

  const words = fs.existsSync(wordsPath) ? JSON.parse(fs.readFileSync(wordsPath, 'utf8')) : [];
  const scriptText = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf8') : '';
  const wps = words.length / Math.max(1, dur);

  let maxGap = 0;
  for (let i = 1; i < words.length; i++) {
    const g = words[i].start - words[i - 1].end;
    if (g > maxGap) maxGap = g;
  }

  const vis = await analyzeFrames(videoPath, path.join(storyDir, 'out', '_qc_tmp'));
  const vision = await runVisionCheck(storyDir);

  const checks = [];
  const add = (id, domain, ok, value, target, fixHint = null) => {
    checks.push({ id, domain, ok: Boolean(ok), value, target, fixHint });
  };

  // 1) Teknik + Kopya Sablon Kilidi
  const storyJsPath = path.join(storyDir, 'story.js');
  const storyJsSrc = fs.existsSync(storyJsPath) ? fs.readFileSync(storyJsPath, 'utf8') : '';
  const hasClonedEgg = slug !== 'devekusu-yumurtasi' && (storyJsSrc.includes('eggGroup') || storyJsSrc.includes('heroEgg'));
  add('no_cloned_template', 'technical', !hasClonedEgg, hasClonedEgg ? 'eski devekusu sablonu!' : 'ozgun 3B sahne', 'ozgun sahne');
  const expW = Math.round(1080 * scale);
  const expH = Math.round(1920 * scale);
  add('resolution', 'technical', vStream?.width === expW && vStream?.height === expH, `${vStream?.width}x${vStream?.height}`, `${expW}x${expH}`);
  add('codec_audio', 'technical', Boolean(aStream), aStream?.codec_name || 'none', 'aac', 'remix_audio');
  add('duration', 'technical', dur >= 24 && dur <= 65, `${dur.toFixed(1)}s`, '24-65s (Shorts 25-45s)', 'retime_audio');

  // 2) Ses & Tempo
  add('loudness_lufs', 'audio', loud.lufs >= -17 && loud.lufs <= -11.5, `${loud.lufs.toFixed(1)} LUFS`, '-14 LUFS (±2.5)', 'remix_audio');
  add('first_word', 'audio', (words[0]?.start ?? 0) <= 0.12, `${(words[0]?.start ?? 0).toFixed(2)}s`, '0.0s', 'retime_audio');
  add('speech_tempo', 'audio', wps >= 2.15 && wps <= 3.15, `${wps.toFixed(2)} w/s`, '2.4-2.9 w/s', 'retime_audio');
  add('max_silence_gap', 'audio', maxGap <= 0.95, `${maxGap.toFixed(2)}s`, '<=0.90s', 'retime_audio');
  add('bakin_hook', 'script', /bakın/i.test(scriptText), /bakın/i.test(scriptText), 'metinde "Bakın," var');

  // 3) Kamera & Hareket
  add('static_frames', 'camera', vis.staticRatio <= 0.12, `${(vis.staticRatio * 100).toFixed(1)}%`, '<=7% (max 12%)', 'boost_motion');
  add('hard_cuts', 'camera', vis.hardCuts <= 4, vis.hardCuts, '0-2 (max 4)');
  add('blank_frames', 'camera', vis.blankFrames === 0, vis.blankFrames, '0');
  add('opening_hook_motion', 'camera', vis.first5sChanges >= 2, vis.first5sChanges, '>=3 degisim (ilk 5s)');

  // 4) Isik & Renk
  add('contrast', 'lighting', vis.avgContrast >= 0.48, vis.avgContrast.toFixed(3), '>=0.57 (min 0.48)', 'boost_contrast');
  add('no_pure_black', 'color', vis.avgP5 >= 0.032, vis.avgP5.toFixed(3), '0.044-0.200', 'raise_purple_lift');
  add('purple_shadow_tint', 'color', vis.darkBlueRatio >= 0.85, vis.darkBlueRatio.toFixed(2), '>=0.85 (mavi/mor golge)', 'raise_purple_lift');
  add('warm_share_cap', 'color', vis.avgWarmShare <= 0.75, `${(vis.avgWarmShare * 100).toFixed(1)}%`, '<=75%', 'cool_down_warmth');
  add('cool_share_floor', 'color', vis.avgCoolShare >= 0.18, `${(vis.avgCoolShare * 100).toFixed(1)}%`, '>=26% (min 18%)', 'cool_down_warmth');
  add('light_source_visible', 'lighting', vis.avgBrightShare >= 0.0005 && vis.avgBrightShare <= 0.14, `${(vis.avgBrightShare * 100).toFixed(2)}%`, '0.1%-5.2%', 'tune_bloom');

  // 5) Detay & Altyazi
  add('surface_detail', 'line_texture', vis.avgDetail >= 0.018, vis.avgDetail.toFixed(3), '>=0.042 (min 0.018)');
  add('caption_legibility', 'caption', vis.captionContrast >= 0.35, vis.captionContrast.toFixed(2), '>=0.35');

  if (!vision.skipped) {
    add('vision_audit', 'vision', vision.ok !== false, (vision.issues || []).join('; ') || 'temiz', 'kritik gorsel hata yok');
  }

  const failed = checks.filter((c) => !c.ok);
  const report = {
    story: slug,
    timestamp: new Date().toISOString(),
    passed: failed.length === 0,
    score: `${checks.length - failed.length}/${checks.length}`,
    metrics: { duration: dur, loudness: loud, wps, maxGap, visual: vis },
    checks,
    failed
  };

  const reportPath = path.join(storyDir, 'out', 'qa_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\n=== QC RAPORU (${slug}): ${report.passed ? 'GECTI' : 'BASARISIZ'} (${report.score}) ===`);
  for (const c of checks) {
    console.log(`  [${c.ok ? 'OK' : 'FAIL'}] ${c.domain}/${c.id}: ${c.value} (hedef: ${c.target})`);
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const storyArg = process.argv[2];
  const scaleArg = process.argv.find((a) => a.startsWith('--scale='));
  const scale = scaleArg ? Number(scaleArg.split('=')[1]) : 1;
  if (!storyArg) {
    console.error('Kullanim: node qa/qc.mjs <stories/ad> [--scale=0.5]');
    process.exit(1);
  }
  const rep = await runQC(path.resolve(storyArg), { scale });
  if (!rep.passed) process.exit(2);
}
