import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { buildHookPromptBlock, cleanAiTells } from './hooks_library.mjs';

function slugify(s) {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

export async function generateStoryFromTopic(rootDir, topicArg = null) {
  const topicsPath = path.join(rootDir, 'topics.json');
  const usedPath = path.join(rootDir, 'used_topics.json');
  const topics = fs.existsSync(topicsPath) ? JSON.parse(fs.readFileSync(topicsPath, 'utf8')) : [];
  const used = fs.existsSync(usedPath) ? JSON.parse(fs.readFileSync(usedPath, 'utf8')) : [];

  let chosen = topicArg
    ? { slug: slugify(topicArg), title: topicArg, angle: topicArg }
    : topics.find((t) => !used.includes(t.slug));

  if (!chosen) {
    throw new Error('topics.json icinde kullanilmamis konu kalmadi. Yeni konu ekleyin.');
  }

  const storyDir = path.join(rootDir, 'stories', chosen.slug);
  const existingStoryJs = path.join(storyDir, 'story.js');
  if (fs.existsSync(existingStoryJs) && fs.existsSync(path.join(storyDir, 'voice', 'script.txt'))) {
    const src = fs.readFileSync(existingStoryJs, 'utf8');
    const isStaleClone = chosen.slug !== 'devekusu-yumurtasi' && !src.includes('createDynamicStory');
    if (!isStaleClone) {
      console.log(`Hazir hikaye kullaniliyor: ${chosen.slug}`);
      return { slug: chosen.slug, storyDir, topic: chosen };
    }
    console.warn(`[generate_story] Eski sablon kopyasi tespit edildi (${chosen.slug}), scene_builder.js ile yeniden uretiliyor!`);
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error(`Yeni hikaye uretmek icin GEMINI_API_KEY gerekli (${chosen.slug}).`);
  }

  // Analitik geri bildirim: en yuksek izlenme/begeni/retention alan onceki kancayi prompt'a besle
  let analyticsHint = '';
  const anPath = path.join(rootDir, 'out_analytics.json');
  if (fs.existsSync(anPath)) {
    try {
      const an = JSON.parse(fs.readFileSync(anPath, 'utf8'));
      const ytList = (an.youtube?.videos || []).filter((v) => v.privacy === 'public' && v.views >= 200);
      const bestYt = ytList.sort((a, b) => ((b.avgViewPct || 0) * 20 + b.likeRate * 500 + b.views) - ((a.avgViewPct || 0) * 20 + a.likeRate * 500 + a.views))[0];
      const bestIg = (an.instagram || []).sort((a, b) => (b.likes || 0) - (a.likes || 0))[0];
      if (bestYt) {
        analyticsHint = `\nKAZANAN YOUTUBE REFERANSI (bu merak ritmini as): "${bestYt.title}" (izlenme=${bestYt.views}, begeniOrani=%${bestYt.likeRate}${bestYt.avgViewPct ? `, izlemeTutma=%${bestYt.avgViewPct.toFixed(1)}` : ''})\n`;
      } else if (bestIg && bestIg.title) {
        analyticsHint = `\nKAZANAN PERFORMANS REFERANSI (bu kanca ritmini ornek al): "${bestIg.title}" (likes=${bestIg.likes})\n`;
      }
    } catch {}
  }

  const STYLES = {
    detective_mystery: 'GIZEM COZUCU TARZ: Sasirtici bir ipucuyla ac, adim adim gizemi coz, finalde tek vurucu gercegi patlat.',
    myth_buster: 'EFSANE YIKICI TARZ: Herkesin dogru sandigi bir yanilgiyla basla, gercek bilimsel/tarihi mekanizmayi net bir ters koseyle acikla.',
    engineering_marvel: 'MUHENDISLIK DEHASI TARZ: Imkansiz gorunen bir sorunla basla, mucidin dahiyane cozumunu somut bir ornekle goster.',
    dramatic_story: 'CANLI HIKAYE TARZ: O gun orada yasanan somut bir anla basla, karakterin beklenmedik hamlesiyle sonlandir.'
  };
  const styleKey = chosen.narrative_style || Object.keys(STYLES)[used.length % 4];
  const styleGuide = STYLES[styleKey] || STYLES.engineering_marvel;
  const hookBlock = buildHookPromptBlock(used.length);

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Sen "yumurta-stili" dikey belgesel Short senaristisin.
Konu: ${chosen.title}
Aci: ${chosen.angle || ''}
ANLATIM TARZI (her video farkli tarzda olmali): ${styleGuide}${analyticsHint}${hookBlock}

KATI KURALLAR:
1. Metin AKICI, DOGAL VE KURALLI TURKCE olsun (Ozne-Nesne-Yuklem). ASLA devrik cumle, ASLA ceviriden bozma yapay ifade kullanma!
2. SIKI VIRAL UZUNLUK: Tam 68-80 kelime (25-30 saniye), 7-8 cok kisa, nefes aldirmayan, vurucu cumle. Uzatma!
3. Ilk kelime 0.0 sn, selam/giris yok. Ilk cumle izleyiciyi durduran sert bir sasirtma veya ters kose olsun.
4. Metnin bir yerinde dinleyiciyi icine ceken dogal bir "Bakın," gecisi bulunsun (ama klise kalip tekrari yapma).
5. Bir karakterin kisa tepki/itiraz repligi tirnak icinde olsun.
6. Celiskili tarih/rakam verme ("275" yerine "yuzlerce").
7. YORUM TETIKLEYEN FINAL + DOGAL DONGU: Sondan bir onceki cumlede gercegi patlat, son cumlede ise izleyiciye yorum yazdiracak cok kisa, dogal bir soru sor (ornek: "Sence bunu bugun kac kisi akil edebilirdi?" veya "Sen olsan aynisini yapar miydin?").
8. Yalnizca asagidaki JSON formatini dondur:
{
  "script": "...",
  "hook_candidates": ["<aday 1>", "<aday 2>", "<aday 3>"],
  "facts": ["...", "..."],
  "hook_card": "<ilk karede ekranda gorunecek 3-5 kelimelik MERAK SORUSU, orn: 'BU BETON NEDEN ERIMIYOR?'>",
  "youtube_title": "... #shorts",
  "youtube_description": "...",
  "instagram_caption": "<merak uyandiran kisa aciklama + tarih meraklisi arkadasina gonder tarzinda dogal DM paylasim daveti>",
  "hashtags": ["#tarih", "#bilim", "#shorts", "#reels"],
  "theme": "ottoman" | "science" | "ancient" | "modern",
  "anchor_words": {
    "wide": "<ilk 5 sn 2. plan kelimesi>",
    "climb": "<ilk 5 sn 3. plan kelimesi>",
    "bakin": "Bakın,",
    "objection": "<itiraz repligi kelimesi>",
    "analogy": "<benzetme gecis kelimesi>",
    "reveal": "<gercek mekanizma kelimesi>",
    "finale": "<son cumle kelimesi>"
  }
}`;

  const models = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
  let res = null;
  let lastErr = null;
  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        res = await ai.models.generateContent({
          model,
          contents: [{ parts: [{ text: prompt }] }],
          config: { responseMimeType: 'application/json' }
        });
        break;
      } catch (err) {
        lastErr = err;
        const msg = String(err.status || err.message || '');
        if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
          console.warn(`[generate_story] ${model} gunluk kota dolu, hemen siradaki modele geciliyor.`);
          break;
        }
        const waitMs = attempt * 4000;
        console.warn(`[generate_story] ${model} deneme ${attempt} basarisiz (${err.status || err.message}), ${waitMs}ms bekleniyor...`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    if (res) break;
  }
  if (!res) throw lastErr || new Error('Tum Gemini modelleri basarisiz oldu.');
  const data = JSON.parse(res.text);

  // Turkce akicilik & devrik cumle + AI-izi temizligi + kelime sayisi kilidi
  data.script = cleanAiTells(data.script);
  let wc = (data.script || '').trim().split(/\s+/).filter(Boolean).length;
  try {
    let polish = null;
    for (const pm of ['gemini-3.5-flash-lite', 'gemini-3.8-flash']) {
      try {
        polish = await ai.models.generateContent({
          model: pm,
          contents: [{
            parts: [{
              text: `Sen usta bir Turkce belgesel metin editorusun. Asagidaki metindeki TUM devrik cumleleri, anlatim bozukluklarini ve yapay AI ifadelerini (uzun tire, "sadece X degil ayni zamanda Y" klisesi, vaaz tonu) temizle; dogal, kuralli (Ozne-Nesne-Yuklem), akici ve ilk yarim saniyede yakalayan bir Turkceye cevir. Uzunluk mutlaka 68 ile 82 kelime arasinda (25-30 sn) olsun. "Bakın," gecisini ve sondaki kisa yorum sorusunu koru. Sadece duzeltilmis metni duz yazi olarak dondur:\n\n${data.script}`
            }]
          }]
        });
        break;
      } catch {}
    }
    const cleaned = cleanAiTells((polish?.text || '').trim().replace(/^["']|["']$/g, ''));
    const cwc = cleaned.split(/\s+/).filter(Boolean).length;
    if (cwc >= 62 && cwc <= 90) {
      data.script = cleaned;
      wc = cwc;
      console.log(`[generate_story] Turkce editor + AI-izi temizligi tamamlandi (${wc} kelime).`);
    }
  } catch (e) {
    console.warn('[generate_story] Turkce editor gecisi atlandi:', e.message);
  }

  fs.mkdirSync(path.join(storyDir, 'voice'), { recursive: true });
  fs.mkdirSync(path.join(storyDir, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(storyDir, 'out'), { recursive: true });

  fs.writeFileSync(path.join(storyDir, 'voice', 'script.txt'), data.script.trim() + '\n');
  fs.writeFileSync(
    path.join(storyDir, 'SCRIPT.md'),
    `# ${chosen.title}\n\n## Olgular\n${(data.facts || []).map((f) => `- ${f}`).join('\n')}\n\n## Metin\n${data.script}\n`
  );
  const diagMap = {
    dome_acoustic_jars: { type: 'acoustic_wave', label: 'HELMHOLTZ AKUSTİK KÜP KESİTİ', t_start: 16.5, dur: 3.2 },
    mansion_tree_rails: { type: 'rail_shift', label: 'RAYLI KÖŞK KAYDIRMA KESİTİ', t_start: 16.5, dur: 3.2 },
    antikythera_gears:  { type: 'gear_ratio', label: 'BRONZ DİŞLİ ÇARK ORANI', t_start: 16.5, dur: 3.2 }
  };
  const diagram = diagMap[chosen.hero_prop] || { type: 'fluid_pressure', label: 'MEKANİZMA KESİT DİYAGRAMI', t_start: 16.5, dur: 3.2 };

  fs.writeFileSync(
    path.join(storyDir, 'metadata.json'),
    JSON.stringify(
      {
        slug: chosen.slug,
        hook_card: data.hook_card || chosen.title.split(' ').slice(0, 5).join(' '),
        diagram,
        title: data.youtube_title,
        youtube_description: data.youtube_description,
        instagram_caption: data.instagram_caption,
        hashtags: (data.hashtags || ['#tarih', '#bilim', '#shorts']).slice(0, 5)
      },
      null,
      2
    )
  );

  // Konuya ozel dinamik 3B story.js uret (ASLA eski videoyu kopyalama!)
  const cfg = {
    name: chosen.slug,
    theme: chosen.theme || data.theme || 'ottoman',
    envType: chosen.env_type || null,
    heroProp: chosen.hero_prop || data.hero_prop || 'science_mechanism',
    leadId: chosen.lead_id || data.lead_id || chosen.slug.split('-')[0],
    leadArchetype: chosen.lead_archetype || data.lead_archetype || 'ottoman_elder',
    sideArchetype: chosen.side_archetype || data.side_archetype || 'ottoman_young',
    anchors: data.anchor_words || {}
  };
  const storySrc = `import { createDynamicStory } from '/engine/src/scene_builder.js';\n\nconst S = createDynamicStory(${JSON.stringify(cfg, null, 2)});\n\nexport const NAME = S.NAME;\nexport const FPS = S.FPS;\nexport const setup = S.setup;\nexport const CUES = S.CUES;\nexport const frame = S.frame;\n`;
  fs.writeFileSync(path.join(storyDir, 'story.js'), storySrc);

  console.log(`Yeni hikaye olusturuldu: ${chosen.slug}`);
  return { slug: chosen.slug, storyDir, topic: chosen };
}
