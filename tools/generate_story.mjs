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
  if (fs.existsSync(path.join(storyDir, 'story.js')) && fs.existsSync(path.join(storyDir, 'voice', 'script.txt'))) {
    console.log(`Hazir hikaye kullaniliyor: ${chosen.slug}`);
    return { slug: chosen.slug, storyDir, topic: chosen };
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error(`Yeni hikaye uretmek icin GEMINI_API_KEY gerekli (${chosen.slug}).`);
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Sen "yumurta-stili" dikey belgesel Short senaristisin.
Konu: ${chosen.title}
Aci: ${chosen.angle || ''}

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
  "youtube_title": "... #shorts",
  "youtube_description": "...",
  "instagram_caption": "...",
  "hashtags": ["#tarih", "#bilim", "#shorts"],
  "theme": "ottoman" | "science" | "ancient",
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

  fs.mkdirSync(path.join(storyDir, 'voice'), { recursive: true });
  fs.mkdirSync(path.join(storyDir, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(storyDir, 'out'), { recursive: true });

  fs.writeFileSync(path.join(storyDir, 'voice', 'script.txt'), data.script.trim() + '\n');
  fs.writeFileSync(
    path.join(storyDir, 'SCRIPT.md'),
    `# ${chosen.title}\n\n## Olgular\n${(data.facts || []).map((f) => `- ${f}`).join('\n')}\n\n## Metin\n${data.script}\n`
  );
  fs.writeFileSync(
    path.join(storyDir, 'metadata.json'),
    JSON.stringify(
      {
        slug: chosen.slug,
        title: data.youtube_title,
        youtube_description: data.youtube_description,
        instagram_caption: data.instagram_caption,
        hashtags: data.hashtags || ['#tarih', '#shorts']
      },
      null,
      2
    )
  );

  // Parametrik story.js olustur (devekusu-yumurtasi motor sablonunu kullanarak)
  const templatePath = path.join(rootDir, 'stories', 'devekusu-yumurtasi', 'story.js');
  let storySrc = fs.readFileSync(templatePath, 'utf8');
  storySrc = storySrc.replace(/export const NAME = '.*?';/, `export const NAME = '${chosen.slug}';`);
  storySrc = storySrc.replace(
    /const ANCHORS = \{[\s\S]*?\};/,
    `const ANCHORS = ${JSON.stringify(data.anchor_words || {}, null, 2)};`
  );
  fs.writeFileSync(path.join(storyDir, 'story.js'), storySrc);

  console.log(`Yeni hikaye olusturuldu: ${chosen.slug}`);
  return { slug: chosen.slug, storyDir, topic: chosen };
}
