/**
 * Turkce Kisa Video & YouTube Hook Kutuphanesi + Puanlama Kapisi
 * Kaynak/Uyarlama: avenoxai/hook-kutuphanesi (CC-BY-4.0)
 */

export const SHORT_HOOK_PATTERNS = [
  { id: 'sonucu_goster', name: 'Sonucu göster, sonra anlat', rule: 'Ilk cumlede sasirtici sonucu somut sayıyla ver, sonra nasil oldugunu ac.', ex: 'İki bin yıllık bu beton deniz suyuna girdikçe taş gibi sertleşiyor.' },
  { id: 'ters_hukum',    name: 'Ters hüküm',                 rule: 'Herkesin dogru sandigi bir bilgiyi ilk 2 saniyede tersine cevir.',       ex: 'Tuzlu deniz suyu modern betonu çürütür ama Roma betonunu güçlendirir.' },
  { id: 'sayi_ile_basla',name: 'Sayı ile başla',             rule: 'Kisa, somut bir rakam ve gerilimle ac; merak boslugu olustur.',         ex: 'İki yüz elli altı küp, sıfır mikrofon ve dev bir kubbe.' },
  { id: 'sahne_girisi',  name: 'Sahne girişi',               rule: 'Izleyiciyi o gun oradaki somut bir anin icine birak.',                  ex: 'Bir ağacın dalı yüzünden koskoca köşkü rayların üstüne aldılar.' },
  { id: 'kiyas',         name: 'Kıyas',                      rule: 'Iki carpici gercegi yan yana koyup keskin farki ilk cumlede vur.',      ex: 'Modern iskeleler elli yılda dağılıyor, iki bin yıllık Roma limanı hala ayakta.' },
  { id: 'soru',          name: 'Merak sorusu',               rule: 'Cevabi hemen merak ettiren tek bir somut soruyla ac.',                  ex: 'Koskoca bir taş kubbenin içine neden yüzlerce boş küp gömersin?' },
  { id: 'gizli_bedel',   name: 'Hata / Bedel',               rule: 'Atlanan bir detayin buyuk sonucunu ilk cumlede patlat.',                ex: 'Tek bir yanlış karışım yüzünden modern beton yıllar içinde çatlayıp dökülüyor.' },
  { id: 'seviye_cerceve',name: 'Seviye / Çerçeve',           rule: 'Bilinmeyen gizli ustalik katmanini acarak izleyiciyi icine cek.',       ex: 'Çoğu kişi bunu sıradan bir süs sanıyor ama aslında dahice bir mühendislik sırrı.' }
];

export const YOUTUBE_TITLE_FAMILIES = [
  { id: 'gizli_gercek', pattern: '[Konunun] asıl nedeni / aslında nasıl çalışıyor', ex: 'Roma Betonu Deniz Suyunda Neden Sertleşiyor? #shorts' },
  { id: 'anlatilmamis', pattern: '[Konunun] kimsenin bilmediği sırrı',              ex: 'Süleymaniye Kubbesindeki 256 Küpün Gizli Sırrı #shorts' },
  { id: 'kiyas_baslik', pattern: '[Eski mucize] vs [Modern çözüm]: Neden fark var?',ex: '2000 Yıllık Roma Limanı Modern Betonu Nasıl Yendi? #shorts' },
  { id: 'buyuk_kirilma',pattern: 'Tek bir detayla [imkansızı] nasıl başardılar?',   ex: 'Tek Bir Dal İçin Koskoca Köşkü Rayla Nasıl Yürüttüler? #shorts' }
];

export function pickHookForRun(index = 0) {
  return {
    shortHook: SHORT_HOOK_PATTERNS[index % SHORT_HOOK_PATTERNS.length],
    titleFamily: YOUTUBE_TITLE_FAMILIES[index % YOUTUBE_TITLE_FAMILIES.length]
  };
}

export function buildHookPromptBlock(index = 0) {
  const { shortHook, titleFamily } = pickHookForRun(index);
  return `
HOOK KUTUPHANESI & PUANLAMA KAPISI (CC-BY-4.0 avenoxai/hook-kutuphanesi):
- ILK YARIM SANIYE KURALI: Selamlasma ("Merhaba", "Biliyor muydunuz") YOK. Ilk kelime doğrudan konunun kalbiyle baslar.
- BU VIDEO ICIN SECILEN ACILIS KALIBI: "${shortHook.name}" -> ${shortHook.rule} (Ornek ritim: "${shortHook.ex}")
- YOUTUBE BASLIK AILESI: "${titleFamily.pattern}" (Ornek: "${titleFamily.ex}")
- 3 ADAY PUANLAMA KURALI: Kafanda 3 farkli acilis cumlesi kur (1: Gizli Gercek, 2: Ters Hukum, 3: Somut Sayi/Sahne), Vaat + Merak + Somutluk puanina gore EN GUCLUSUNU secip "script"in ilk cumlesi yap ve "hook_candidates" alanina yaz.
- "AI YAZMIS" KIRMIZI BAYRAKLARI (KESIN YASAK):
  * Uzun tire ("—" veya "–") ASLA kullanma.
  * Bos karsitlik klisesi ("Bu sadece X degil, ayni zamanda Y") ASLA kullanma.
  * Klişe/vaaz kelimeleri ("yuzde 99", "konfor alani", "inanilmaz bir yolculuk", "gelin birlikte bakalim") ASLA kullanma.
  * Muglak sifat ("cok verimli", "harika") yerine somut sayi veya gozle gorulur detay yaz.`;
}

export function cleanAiTells(text) {
  if (!text) return '';
  return text
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
