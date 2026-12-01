import 'dotenv/config';

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function uploadInstagramReel(publicVideoUrl, meta) {
  const { IG_USER_ID, IG_ACCESS_TOKEN } = process.env;
  if (!IG_USER_ID || !IG_ACCESS_TOKEN) {
    console.warn('[Instagram] IG_USER_ID veya IG_ACCESS_TOKEN eksik, yukleme atlandi.');
    return { skipped: true, reason: 'missing_credentials' };
  }
  if (!publicVideoUrl) {
    console.warn('[Instagram] PUBLIC_VIDEO_URL tanimli degil (Instagram Graph API herkese acik MP4 URL gerektirir).');
    return { skipped: true, reason: 'missing_public_video_url' };
  }

  // IGAA/IGQW token -> graph.instagram.com (Instagram Login API), EAA token -> graph.facebook.com
  const GRAPH = IG_ACCESS_TOKEN.startsWith('IG')
    ? 'https://graph.instagram.com/v21.0'
    : 'https://graph.facebook.com/v21.0';

  const tags = (meta.hashtags || ['#tarih', '#bilim', '#reels']).slice(0, 5);
  const caption = `${meta.instagram_caption || meta.title || ''}\n\n${tags.join(' ')}`;

  // 1) Reels konteyneri olustur (0.5s kanca kapak karesiyle)
  const createUrl = new URL(`${GRAPH}/${IG_USER_ID}/media`);
  createUrl.searchParams.set('media_type', 'REELS');
  createUrl.searchParams.set('video_url', publicVideoUrl);
  createUrl.searchParams.set('caption', caption);
  createUrl.searchParams.set('share_to_feed', 'true');
  createUrl.searchParams.set('thumb_offset', '500');
  createUrl.searchParams.set('access_token', IG_ACCESS_TOKEN);

  const createRes = await fetch(createUrl, { method: 'POST' });
  const createData = await createRes.json();
  if (!createRes.ok || !createData.id) {
    throw new Error(`Instagram konteyner hatasi: ${JSON.stringify(createData)}`);
  }
  const creationId = createData.id;

  // 2) Islenmesini bekle
  for (let i = 0; i < 30; i++) {
    await sleep(5000);
    const stRes = await fetch(
      `${GRAPH}/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(IG_ACCESS_TOKEN)}`
    );
    const st = await stRes.json();
    if (st.status_code === 'FINISHED') break;
    if (st.status_code === 'ERROR') {
      throw new Error(`Instagram video isleme hatasi: ${JSON.stringify(st)}`);
    }
  }

  // 3) Yayinla
  const pubUrl = new URL(`${GRAPH}/${IG_USER_ID}/media_publish`);
  pubUrl.searchParams.set('creation_id', creationId);
  pubUrl.searchParams.set('access_token', IG_ACCESS_TOKEN);
  const pubRes = await fetch(pubUrl, { method: 'POST' });
  const pubData = await pubRes.json();
  if (!pubRes.ok || !pubData.id) {
    throw new Error(`Instagram yayin hatasi: ${JSON.stringify(pubData)}`);
  }

  console.log(`[Instagram] Reels yayinlandi: media_id=${pubData.id}`);
  return { ok: true, mediaId: pubData.id };
}
