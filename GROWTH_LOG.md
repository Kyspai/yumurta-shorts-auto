# Sır Kafa — Günlük Gelişim & Analiz Günlüğü

## Kurulum (2026-11-27)
- **Kanal:** Sır Kafa (YouTube Shorts + Instagram Reels)
- **İlk Video:** `devekusu-yumurtasi` ("Mimar Sinan Avizelere Neden Devekuşu Yumurtası Astı?")
- **İlk QC Skoru:** 20/20 GEÇTİ (`35.3s`, `2.55 kelime/sn`, `-14.0 LUFS`, kontrast `0.778`, `0` boş kare, seamless loop aktif)
- **Çözülen İlk Mühendislik Bulguları:**
  1. `toon.js` tuval ortalama (çift `CW/2` kayması) düzeltildi.
  2. `toon.js` uzak setlerde (`x=200/300`) dünya koordinatlı billboard (`getWorldPosition` + pitch) eklendi.
  3. `bosluk_kes.mjs`, `mix.mjs`, `zarf.mjs` `wavefile` 16-bit PCM `32768` normalizasyon hatası giderildi.
  4. `mix.mjs` ağır bass/dum/pad kaldırıldı, `110 Hz` high-pass eklendi.
  5. `story.js` + `tts_gemini.mjs` heyecanlı anlatım + boş duvarsız kamera + seamless loop uygulandı.

## Günlük İyileştirme Checklist'i (Her Çalışmada Uygulanır)
1. Son üretilen videonun `out/qa_report.json` metriklerini incele; sınırda kalan (ör. kontrast < 0.62, açılış hareketi < 6, tempo < 2.45) alan varsa motor/şablonu iyileştir.
2. Her yeni hikâyede en az 3 farklı 3B set ve döneme uygun farklı karakter kostümü/şapkası kullan.
3. İlk 5 saniyede mutlaka 4 ayrı plan ve güçlü paradoks kancası doğrula.
4. Son cümleyi ilk cümleye anlamca ve kamera pozisyonu olarak kusursuz döngüye bağla.
5. `topics.json` 3'ten az kullanılmamış konuya düşerse 10 yeni tarih/bilim paradoksu ekle.
