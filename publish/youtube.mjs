import 'dotenv/config';
import fs from 'node:fs';
import { google } from 'googleapis';

export async function uploadYouTubeShort(videoPath, meta) {
  const { YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN } = process.env;
  if (!YOUTUBE_CLIENT_ID || !YOUTUBE_CLIENT_SECRET || !YOUTUBE_REFRESH_TOKEN) {
    console.warn('[YouTube] OAuth secretlari eksik, yukleme atlandi.');
    return { skipped: true, reason: 'missing_credentials' };
  }

  const oauth2 = new google.auth.OAuth2(YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET);
  oauth2.setCredentials({ refresh_token: YOUTUBE_REFRESH_TOKEN });
  const youtube = google.youtube({ version: 'v3', auth: oauth2 });

  const title = (meta.title || 'Tarih Belgeseli #shorts').slice(0, 98);
  const tags = (meta.hashtags || ['#shorts', '#tarih']).map((t) => t.replace(/^#/, ''));
  const description = `${meta.youtube_description || title}\n\n${(meta.hashtags || ['#shorts']).join(' ')}`;

  const res = await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: title.includes('#shorts') ? title : `${title} #shorts`.slice(0, 100),
        description,
        tags,
        categoryId: '27', // Education
        defaultLanguage: 'tr',
        defaultAudioLanguage: 'tr'
      },
      status: {
        privacyStatus: process.env.YOUTUBE_PRIVACY || 'public',
        selfDeclaredMadeForKids: false
      }
    },
    media: {
      body: fs.createReadStream(videoPath)
    }
  });

  const videoId = res.data.id;
  console.log(`[YouTube] Short yuklendi: https://youtube.com/shorts/${videoId}`);
  return { ok: true, videoId, url: `https://youtube.com/shorts/${videoId}` };
}
