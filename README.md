# Yumurta Shorts Auto — Uçtan Uca Üretim, Kalite Kontrol (QC) ve Yayın Otomasyonu

30–45 saniyelik dikey (`1080×1920`, 30 fps) **yumurta-stili** 3B/2B belgesel Short'ları otomatik üreten, 6 farklı alanda kalite kontrolünden geçirip hata varsa düzelterek yeniden render alan ve yalnızca QC'den geçen videoları **YouTube Shorts** ile **Instagram Reels**'e resmi API'lerle yükleyen tam otomatik sistem.

## Mimari

1. **Konu & Senaryo (`topics.json`, `tools/generate_story.mjs`):** Sıradaki kullanılmamış konuyu seçer, kaynak doğrulamalı 9 cümlelik senaryo ve başlık/etiket paketini üretir.
2. **Ses & Zamanlama (`tools/tts_gemini.mjs`, `bosluk_kes.mjs`, `kelime_saat.mjs`, `zarf.mjs`, `mix.mjs`):** Google Gemini TTS (`Sadaltager`) → boşluk kısaltma ve tempo ayarı (2.4–2.9 kelime/sn) → kelime zamanlaması (`words.json`) → dudak zarfı (`env.json`) → Hicaz ud/davul + SFX miks (`-14 LUFS`).
3. **3B/2B Render Motoru (`engine/`):** `three.js` + Canvas 2D karakter (`Toon`, `Arm3D`) + 8 aşamalı post-processing (mürekkep, lens DoF, 5 seviye HDR bloom, renk düzeltme) + Puppeteer + `ffmpeg` (`crf 16`, `AAC 256k`).
4. **Kapsamlı Kalite Kontrol & Otomatik Düzeltme (`qa/qc.mjs`, `qa/autofix.mjs`, `orchestrator.mjs`):**
   - **Teknik:** Çözünürlük, ses akışı, süre (30–65 sn).
   - **Ses & Tempo:** LUFS (-14), ilk kelime (0.0 sn), kelime/sn, maksimum sessizlik (≤0.9 sn), `"Bakın,"` kancası.
   - **Kamera & Hareket:** Sabit kare oranı, sert kesme sayısı, boş/whip karesi kontrolü, ilk 5 sn kanca hareketi.
   - **Işık & Renk:** Kontrast (`p95−p5`), saf siyah olmaması, mavi/mor gölge tonu, sıcak ≤%75 / soğuk ≥%26 dengesi, görünür ışık kaynağı.
   - **Detay & Altyazı:** Yerel doku ayrıntısı ve %70 yükseklikte altyazı okunurluğu.
   - **Görsel Denetim (Gemini Vision):** Still karelerinde kesik şapka, boşta el, yüzü kapatan altyazı kontrolü.
   - **Düzeltme Döngüsü:** Hata tespit edilirse `qa_override.json` veya ses zamanlaması otomatik güncellenir ve en fazla 3 kez yeniden render alınır. QC geçmezse yayın **engellenir**.
5. **Resmi API Yayınlama (`publish/`):**
   - **YouTube Shorts:** YouTube Data API v3 (`OAuth2`).
   - **Instagram Reels:** Meta Instagram Graph API (`REELS` konteyneri + GitHub Release herkese açık MP4 URL).

## GitHub Actions Kurulumu (Secrets)

Repo ayarlarından **Settings → Secrets and variables → Actions** altına şu secret'ları ekleyin:

| Secret | Açıklama |
|---|---|
| `GEMINI_API_KEY` | Senaryo, Google Gemini TTS (`Sadaltager`), kelime hizalama ve görsel QC |
| `YOUTUBE_CLIENT_ID` | Google Cloud Console OAuth 2.0 Client ID |
| `YOUTUBE_CLIENT_SECRET` | Google Cloud Console OAuth 2.0 Client Secret |
| `YOUTUBE_REFRESH_TOKEN` | Yerelde `npm run auth:youtube` çalıştırılarak tek seferde alınır |
| `IG_USER_ID` | Instagram Business/Creator hesap ID'si |
| `IG_ACCESS_TOKEN` | Meta uzun ömürlü Graph API erişim token'ı (`instagram_content_publish`) |

> Not: Instagram Graph API herkese açık MP4 URL gerektirdiği için `.github/workflows/auto-short.yml` QC geçen videoyu geçici olarak GitHub Release asset olarak yayınlayıp URL'yi Instagram'a iletir. (Instagram'ın indirebilmesi için Release URL'sinin erişilebilir olması gerekir; repo private ise Cloudflare R2/S3 gibi herkese açık bir `PUBLIC_VIDEO_URL` kullanın.)

## Yerel Çalıştırma

```bash
npm run install:all
cp .env.example .env
# Tam uctan uca test (QC + AutoFix dahil, yayinsiz)
node orchestrator.mjs --story=devekusu-yumurtasi --scale=0.5 --mock-tts
# Tam cozunurluk + yayin
node orchestrator.mjs --story=devekusu-yumurtasi --scale=1 --publish
```
