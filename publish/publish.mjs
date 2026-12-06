import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { uploadYouTubeShort } from './youtube.mjs';
import { uploadInstagramReel } from './instagram.mjs';

export async function publishAll(storyDir) {
  const slug = path.basename(storyDir);
  const videoPath = path.join(storyDir, 'out', `${slug}.mp4`);
  const qaPath = path.join(storyDir, 'out', 'qa_report.json');
  const metaPath = path.join(storyDir, 'metadata.json');

  if (!fs.existsSync(qaPath)) {
    throw new Error('QC raporu (qa_report.json) olmadan video yayinlanamaz!');
  }
  const qa = JSON.parse(fs.readFileSync(qaPath, 'utf8'));
  if (!qa.passed) {
    throw new Error(`QC BASARISIZ (${qa.score})! Yayin engellendi.`);
  }

  const meta = fs.existsSync(metaPath)
    ? JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    : { title: `${slug} #shorts`, hashtags: ['#shorts', '#tarih'] };

  let yt = { ok: false, skipped: true };
  try {
    yt = await uploadYouTubeShort(videoPath, meta);
  } catch (err) {
    console.error('[YouTube] Yukleme hatasi (Instagram devam edecek):', err.message);
    yt = { ok: false, error: err.message };
  }

  let ig = { ok: false, skipped: true };
  try {
    ig = await uploadInstagramReel(process.env.PUBLIC_VIDEO_URL || null, meta);
  } catch (err) {
    console.error('[Instagram] Yukleme hatasi:', err.message);
    ig = { ok: false, error: err.message };
  }

  const log = {
    story: slug,
    publishedAt: new Date().toISOString(),
    qaScore: qa.score,
    youtube: yt,
    instagram: ig
  };
  fs.writeFileSync(path.join(storyDir, 'out', 'publish_log.json'), JSON.stringify(log, null, 2));
  console.log('Yayin ozeti kaydedildi:', path.join(storyDir, 'out', 'publish_log.json'));

  // Yayin basariliysa used_topics.json kuyrugunu mutlaka guncelle (ayni konu tekrar yuklenmesin!)
  if (yt?.ok || ig?.ok) {
    const rootDir = path.resolve(storyDir, '..', '..');
    const usedPath = path.join(rootDir, 'used_topics.json');
    const used = fs.existsSync(usedPath) ? JSON.parse(fs.readFileSync(usedPath, 'utf8')) : [];
    if (!used.includes(slug)) {
      used.push(slug);
      fs.writeFileSync(usedPath, JSON.stringify(used, null, 2) + '\n');
      console.log(`used_topics.json guncellendi: "${slug}" eklendi (toplam ${used.length}).`);
    }
  }
  return log;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  const storyDir = process.argv[2];
  if (!storyDir) {
    console.error('Kullanim: node publish/publish.mjs <stories/ad>');
    process.exit(1);
  }
  await publishAll(path.resolve(storyDir));
}
