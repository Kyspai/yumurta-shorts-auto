import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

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
    `${base}/${IG_USER_ID}/media?fields=id,caption,media_type,timestamp,permalink,like_count,comments_count&limit=10&access_token=${encodeURIComponent(IG_ACCESS_TOKEN)}`
  );
  const mediaJson = await mediaRes.json();
  const items = mediaJson.data || [];
  const report = [];

  for (const m of items) {
    let insights = {};
    try {
      const insRes = await fetch(
        `${base}/${m.id}/insights?metric=reach,saved,shares,views&access_token=${encodeURIComponent(IG_ACCESS_TOKEN)}`
      );
      const insJson = await insRes.json();
      for (const row of insJson.data || []) {
        insights[row.name] = row.values?.[0]?.value ?? 0;
      }
    } catch {}
    report.push({
      id: m.id,
      date: (m.timestamp || '').slice(0, 10),
      title: (m.caption || '').split('\n')[0].slice(0, 70),
      likes: m.like_count ?? 0,
      comments: m.comments_count ?? 0,
      views: insights.views ?? 0,
      reach: insights.reach ?? 0,
      shares: insights.shares ?? 0,
      saved: insights.saved ?? 0,
      url: m.permalink || ''
    });
  }

  const outPath = path.resolve('out_analytics.json');
  fs.writeFileSync(outPath, JSON.stringify({ updatedAt: new Date().toISOString(), instagram: report }, null, 2));
  console.table(report.map(({ date, title, views, reach, shares, likes }) => ({ date, title, views, reach, shares, likes })));
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))) {
  await fetchInstagramInsights();
}
