// v6.2.0 채팅 번역. 서버·키 없이 동작하는 두 가지 방법만 쓴다.
//  1) 브라우저 내장 번역(Chrome 의 Translator API): 문장이 기기 밖으로 나가지 않는다. 지원하는 브라우저에서만.
//  2) 지원하지 않으면, 사용자가 누른 그 메시지만 Google 번역 웹페이지를 새 탭으로 연다(링크 방식 — 앱이 몰래 보내지 않음).
export function detectScript(text) {
  const s = String(text || '');
  if (/[가-힯ᄀ-ᇿ]/.test(s)) return 'ko';
  if (/[぀-ヿ]/.test(s)) return 'ja';
  if (/[一-鿿]/.test(s)) return 'zh';
  return ''; // 로마자: 영어/인도네시아어는 글자만으로 구분이 어렵다
}
export function webTranslateUrl(text, to) {
  return `https://translate.google.com/?sl=auto&tl=${encodeURIComponent(to)}&text=${encodeURIComponent(String(text).slice(0, 1500))}&op=translate`;
}
export function nativeSupported(g = globalThis) { return typeof g.Translator?.create === 'function'; }

const ID_W = new Set('yang dan di ini itu saya aku kamu kau tidak nggak gak ga ya apa dengan untuk ke dari mau sudah udah belum bisa banget sih dong kok lagi juga aja saja akan ada atau karena kalau jadi sama terima kasih selamat pagi siang sore malam halo kabar bagus senang sekali kita kami mereka dia anda bukan sangat masih cuma tapi tetapi sedang hari besok kemarin'.split(' '));
const EN_W = new Set("the and is are was were you your i me my to of in it that this what have has for with hello hi thanks thank please good morning night how not do does did will would can could just so but or be been very really love like want need see you're it's i'm dont don't today tomorrow yesterday".split(' '));
/** 영어/인니어 보조 판별: 흔한 단어 수를 비교해 차이가 날 때만 답한다(언어 감지 기능이 없는 브라우저용) */
export function guessLatin(text) {
  let id = 0; let en = 0;
  for (const w of String(text || '').toLowerCase().match(/[a-z']+/g) || []) { if (ID_W.has(w)) id += 1; if (EN_W.has(w)) en += 1; }
  return id > en ? 'id' : en > id ? 'en' : '';
}
async function detectLatin(text, hint, g) {
  try {
    if (typeof g.LanguageDetector?.create === 'function') {
      const d = await g.LanguageDetector.create(); const r = await d.detect(text);
      const top = r?.[0]?.detectedLanguage; if (top === 'id' || top === 'en') return top;
    }
  } catch { /* 무시 */ }
  return guessLatin(text) || hint || 'en';
}
/** → { ok:true, text, from } | { ok:false, reason:'same'|'unsupported'|'failed' } */
export async function translateNative(text, to, { hint = '', g = globalThis, timeoutMs = 20000 } = {}) {
  if (!nativeSupported(g)) return { ok: false, reason: 'unsupported' };
  const from = detectScript(text) || await detectLatin(text, hint, g);
  if (from === to) return { ok: false, reason: 'same', from };
  const work = (async () => {
    const av = await g.Translator.availability?.({ sourceLanguage: from, targetLanguage: to });
    if (av === 'unavailable') return { ok: false, reason: 'unsupported', from };
    const tr = await g.Translator.create({ sourceLanguage: from, targetLanguage: to }); // 처음에는 언어 팩을 내려받느라 오래 걸릴 수 있다
    return { ok: true, text: String(await tr.translate(text)), from };
  })();
  const limit = new Promise((res) => setTimeout(() => res({ ok: false, reason: 'failed', from }), timeoutMs));
  try { return await Promise.race([work, limit]); } catch { return { ok: false, reason: 'failed', from }; }
}
