import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { google } from 'googleapis';

export async function fetchInstagramInsights() {
  const { IG_USER_ID, IG_ACCESS_TOKEN } = process.env;
  if (!IG_USER_ID || !IG_ACCESS_TOKEN) {
    console.log('[analytics] IG credentials eksik, atlandi.');
    return [];
  }
  const base = IG_ACCESS_TOKEN.startsWith('IG')
    ? 'https://graph.instagram.com/v21.0'
    : 'https://graph.facebook.com/v21.0';

  const mediaRes = await fetch(
    `${base}/${IG_USER_ID}/media?fields=id,caption,media_type,timestamp,permalink,like_count,comments_count&limit=15&access_token=${encodeURIComponent(IG_ACCESS_TOKEN)}`
  );
  const mediaJson = await mediaRes.json();
  const items = mediaJson.data || [];
  const report = [];
  let insightsAvailable = true;

  for (const m of items) {
    let insights = {};
    if (insightsAvailable) {
      try {
        const insRes = await fetch(
          `${base}/${m.id}/insights?metric=views,reach,saved,shares&access_token=${encodeURIComponent(IG_ACCESS_TOKEN)}`
        );
        const insJson = await insRes.json();
        if (insJson.error?.code === 10) {
          insightsAvailable = false;
        } else {
          for (const row of insJson.data || []) {
            insights[row.name] = row.values?.[0]?.value ?? 0;
          }
        }
      } catch {}
    }
    report.push({
      id: m.id,
      date: (m.timestamp || '').slice(0, 10),
      title: (m.caption || '').split('\n')[0].slice(0, 70),
      likes: m.like_count ?? 0,
      comments: m.comments_count ?? 0,
      views: insightsAvailable ? (insights.views ?? 0) : null,
      reach: insightsAvailable ? (insights.reach ?? 0) : null,
      shares: insightsAvailable ? (insights.shares ?? 0) : null,
      saved: insightsAvailable ? (insights.saved ?? 0) : null,
      url: m.permalink || ''
    });
  }
  if (!insightsAvailable) {
    console.log('[analytics] IG not: instagram_business_manage_insights izni yok; begeni/yorum okundu.');
  }
  return report;
}

export async function fetchYouTubeAnalytics() {
  const { YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN } = process.env;
  if (!YOUTUBE_CLIENT_ID || !YOUTUBE_CLIENT_SECRET || !YOUTUBE_REFRESH_TOKEN) {
    console.log('[analytics] YouTube credentials eksik, atlandi.');
    return { channel: null, videos: [] };
  }

  const oauth2 = new google.auth.OAuth2(YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET);
  oauth2.setCredentials({ refresh_token: YOUTUBE_REFRESH_TOKEN });
  const yt = google.youtube({ version: 'v3', auth: oauth2 });

  const chRes = await yt.channels.list({ part: ['statistics', 'contentDetails', 'snippet'], mine: true });
  const ch = chRes.data.items?.[0];
  if (!ch) return { channel: null, videos: [] };

  const pl = await yt.playlistItems.list({
    part: ['contentDetails'],
    playlistId: ch.contentDetails.relatedPlaylists.uploads,
    maxResults: 20
  });
  const ids = (pl.data.items || []).map((i) => i.contentDetails.videoId);
  if (!ids.length) return { channel: ch.statistics, videos: [] };

  const vRes = await yt.videos.list({ part: ['snippet', 'statistics', 'contentDetails', 'status'], id: ids });
  const retentionById = {};
  try {
    const yta = google.youtubeAnalytics({ version: 'v2', auth: oauth2 });
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(Date.now() - 60 * 86400 * 1000).toISOString().slice(0, 10);
    const r = await yta.reports.query({
      ids: 'channel==MINE',
      startDate,
      endDate,
      metrics: 'views,averageViewDuration,averageViewPercentage,subscribersGained',
      dimensions: 'video',
      filters: `video==${ids.join(',')}`
    });
    for (const row of r.data.rows || []) {
      retentionById[row[0]] = {
        views: Number(row[1] || 0),
        avgViewSec: Number(row[2] || 0),
        avgViewPct: Number(row[3] || 0),
        subsGained: Number(row[4] || 0)
      };
    }
  } catch (e) {
    console.log('[analytics] YouTube Analytics retention okunamadi (scope yenileme gerekebilir):', e.message);
  }

  const videos = (vRes.data.items || []).map((v) => {
    const ret = retentionById[v.id] || {};
    const views = Number(v.statistics?.viewCount || 0);
    const likes = Number(v.statistics?.likeCount || 0);
    return {
      id: v.id,
      date: (v.snippet?.publishedAt || '').slice(0, 10),
      privacy: v.status?.privacyStatus || 'public',
      title: (v.snippet?.title || '').slice(0, 70),
      views,
      likes,
      likeRate: views > 0 ? Number(((likes / views) * 100).toFixed(2)) : 0,
      comments: Number(v.statistics?.commentCount || 0),
      avgViewSec: ret.avgViewSec ?? null,
      avgViewPct: ret.avgViewPct ?? null,
      subsGained: ret.subsGained ?? null
    };
  });

  return { channel: ch.statistics, videos };
}

export async function runAllAnalytics() {
  const [instagram, youtube] = await Promise.all([fetchInstagramInsights(), fetchYouTubeAnalytics()]);
  const outPath = path.resolve('out_analytics.json');
  const payload = { updatedAt: new Date().toISOString(), instagram, youtube };
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));

  console.log('\n=== YOUTUBE SHORTS ANALIZ ===');
  if (youtube.videos.length) {
    console.table(youtube.videos.map(({ date, privacy, title, views, likes, likeRate, avgViewPct }) => ({
      date, privacy, title: title.slice(0, 42), views, likes, likeRate: `${likeRate}%`, retention: avgViewPct != null ? `${avgViewPct.toFixed(1)}%` : '-'
    })));
  }
  console.log('\n=== INSTAGRAM REELS ANALIZ ===');
  if (instagram.length) {
    console.table(instagram.map(({ date, title, likes, comments, views }) => ({
      date, title: title.slice(0, 42), likes, comments, views: views ?? 'izin_yok'
    })));
  }
  return payload;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  await runAllAnalytics();
}
