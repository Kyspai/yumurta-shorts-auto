import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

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

  // Analitik geri bildirim: en cok izlenen/paylasilan onceki kanca stilini prompt'a besle
  let analyticsHint = '';
  const anPath = path.join(rootDir, 'out_analytics.json');
  if (fs.existsSync(anPath)) {
    try {
      const an = JSON.parse(fs.readFileSync(anPath, 'utf8'));
      const best = (an.instagram || []).sort((a, b) => (b.views + b.shares * 10) - (a.views + a.shares * 10))[0];
      if (best && best.title) {
        analyticsHint = `\nKAZANAN PERFORMANS REFERANSI (bu kanca ritmini ornek al): "${best.title}" (views=${best.views}, shares=${best.shares})\n`;
      }
    } catch {}
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Sen "yumurta-stili" dikey belgesel Short senaristisin.
Konu: ${chosen.title}
Aci: ${chosen.angle || ''}${analyticsHint}

KATI KURALLAR:
1. Metin Turkce, 88-98 kelime (34-40 saniye), 9 vurucu cumle.
2. Ilk kelime 0.0 sn, selam/giris yok. Ilk cumle paradoks kanca.
3. Ikinci cumle veya aciklamaya geciste mutlaka "Bakın," kullan.
4. Bir itiraz/gulme repligi tirnak icinde olsun.
5. Gercek mekanizmayi gundelik bir benzetmeyle acikla.
6. Celiskili tarih/rakam verme ("275" yerine "yuzlerce").
7. SEAMLESS LOOP KURALI: Son cumle yarim kesilip ("...iste tam da bu yuzden") dogrudan ilk cumlenin basina anlamca kusursuz baglansin.
8. Yalnizca asagidaki JSON formatini dondur:
{
  "script": "...",
  "facts": ["...", "..."],
  "hook_card": "<kapak ve ilk 2 saniye icin 3-5 kelimelik vurucu baslik>",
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
        const waitMs = attempt * 4000;
        console.warn(`[generate_story] ${model} deneme ${attempt} basarisiz (${err.status || err.message}), ${waitMs}ms bekleniyor...`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    if (res) break;
  }
  if (!res) throw lastErr || new Error('Tum Gemini modelleri basarisiz oldu.');
  const data = JSON.parse(res.text);

  // Kelime sayisi kilidi: 84 kelimeden kisaysa (30s alti) otomatik genislet
  let wc = (data.script || '').trim().split(/\s+/).filter(Boolean).length;
  if (wc < 84) {
    console.warn(`[generate_story] Metin kisa (${wc} kelime), 92-100 kelimeye genisletiliyor...`);
    try {
      const exp = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{
          parts: [{
            text: `Asagidaki Turkce kisa belgesel metnini TAM 92 ile 100 kelime arasina genislet. "Bakın," gecisini, tirnakli itiraz repligini, gundelik benzetmeyi ve basa baglanan yarim son cumleyi ("...iste tam da bu yuzden") mutlaka koru. Sadece genisletilmis metni duz yazi olarak dondur:\n\n${data.script}`
          }]
        }]
      });
      const expanded = (exp.text || '').trim().replace(/^["']|["']$/g, '');
      if (expanded.split(/\s+/).length >= 82) {
        data.script = expanded;
        wc = expanded.split(/\s+/).length;
        console.log(`[generate_story] Genisletildi: ${wc} kelime.`);
      }
    } catch (e) {
      console.warn('[generate_story] Genisletme atlandi:', e.message);
    }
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
