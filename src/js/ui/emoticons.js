// v4.1.0: 채팅 이모티콘 — 텍스트 이모티콘 50 · 스티커 50 · 빠른 메시지 20(문구는 i18n `qm.N`).
// 스티커는 서버에 이미지를 올리지 않고 `[[st:NN]]` 토큰만 보낸다(500자 제한·보안규칙 그대로).
// 받는 쪽 앱이 같은 번호의 스티커 그림을 그려 준다. 구버전 앱에서는 토큰이 글자로 보인다.
import { h } from '../utils/dom.js';
import { getLang, t } from '../i18n/index.js';

export const TEXT_EMOTICONS = [
  '(^_^)', '(^o^)/', '(＾▽＾)', '(*^^*)', '(≧▽≦)', '(^∇^)', 'ㅎㅎ', 'ㅋㅋㅋ', '^^', '^_^;',
  '(๑˃ᴗ˂)ﻭ', '(づ｡◕‿‿◕｡)づ', '(｡♥‿♥｡)', '(♡´▽`♡)', '(*´▽`*)', '(´∀`)♡', '♡(ӦｖӦ｡)', '(´,,•ω•,,)♡', '(˘³˘)♥', '(●´ω｀●)',
  '(T_T)', '(ㅜ_ㅜ)', '(；ω；)', '(╥﹏╥)', '(´；ω；`)', '(._.)', '(-_-;)', '(ー_ー)!!', '(・_・;)', '(°ー°〃)',
  '(＞_＜)', '(>_<)', '(ﾉ´ヮ`)ﾉ*:･ﾟ✧', '٩(◕‿◕｡)۶', '＼(^o^)／', '(•̀ᴗ•́)و', '(ง •̀_•́)ง', 'ヽ(´▽`)/', '( ´ ▽ ` )ﾉ', '(｡•̀ᴗ-)✧',
  '(ㅇㅅㅇ)', '(◎_◎;)', '(⊙_⊙)?', '¯\\_(ツ)_/¯', '(・ω・)ノ', '(._.)>', 'm(_ _)m', '(-ω-)zzZ', '☆彡', '♪♬(๑•ᴗ•๑)',
];

// [emoji, ko, en] — 번호 = 배열 인덱스+1 (순서를 바꾸면 기존 메시지의 그림이 달라지므로 끝에만 추가할 것)
export const ST_EMOJI = (i) => ST[i]?.[0] || '';
const ST = [
  ['👋', '안녕!', 'Hi!'], ['😊', '반가워요', 'Nice to meet you'], ['😄', '하하하', 'Haha'], ['🥰', '좋아요', 'Love it'], ['😍', '최고!', 'Awesome'],
  ['👍', '좋아', 'Good'], ['👏', '짝짝짝', 'Bravo'], ['🙏', '감사해요', 'Thanks'], ['🙇', '죄송해요', 'Sorry'], ['😢', '엉엉', 'Sad'],
  ['😭', '슬퍼요', 'Crying'], ['😮', '어머!', 'Wow'], ['🤔', '글쎄요', 'Hmm'], ['😴', '졸려요', 'Sleepy'], ['🥱', '하암', 'Yawn'],
  ['😋', '맛있겠다', 'Yummy'], ['🍚', '식사하셨어요?', 'Had a meal?'], ['☕', '차 한잔해요', 'Coffee?'], ['🍵', '따뜻한 차', 'Tea time'], ['🍺', '건배!', 'Cheers!'],
  ['🍜', '국수 먹을까요', 'Noodles?'], ['🍎', '사과 드세요', 'Apple?'], ['🌞', '좋은 아침', 'Good morning'], ['🌙', '안녕히 주무세요', 'Good night'], ['☀️', '날씨 좋아요', 'Nice weather'],
  ['🌧️', '비가 와요', 'Rainy'], ['❄️', '추워요', 'Cold'], ['🌸', '꽃구경 가요', 'Flowers'], ['🍁', '단풍 좋아요', 'Autumn'], ['⛰️', '등산 가요', 'Hiking'],
  ['🚶', '산책해요', 'Stroll?'], ['🎵', '노래해요', 'Sing along'], ['💃', '춤춰요', 'Dance'], ['🎣', '낚시 가요', 'Fishing'], ['📷', '사진 찍어요', 'Photo time'],
  ['🎁', '선물이에요', 'A gift'], ['🎂', '생일 축하해요', 'Happy birthday'], ['🎉', '축하해요', 'Congrats'], ['💐', '꽃다발', 'Bouquet'], ['❤️', '사랑해요', 'Love you'],
  ['💌', '편지 왔어요', 'A letter'], ['📞', '전화할게요', 'Call you'], ['⏰', '약속 시간!', 'Meet time'], ['📍', '여기예요', 'I am here'], ['🚌', '가는 중이에요', 'On my way'],
  ['💪', '힘내세요', 'Cheer up'], ['🍀', '행운을 빌어요', 'Good luck'], ['🤝', '친구해요', 'Be friends'], ['🙌', '만세!', 'Hooray'], ['😎', '멋져요', 'Cool'],
];
export const STICKER_COUNT = ST.length;
const HUES = [340, 28, 48, 150, 190, 215, 265, 310];
const TOKEN = /^\[\[st:(\d{2})\]\]$/;
const pad = (n) => String(n).padStart(2, '0');

export const stickerToken = (i) => `[[st:${pad(i + 1)}]]`;
export const parseSticker = (text) => { const m = TOKEN.exec(String(text || '').trim()); const i = m ? Number(m[1]) - 1 : -1; return i >= 0 && i < ST.length ? i : -1; };
export const caption = (i) => (getLang() === 'ko' ? ST[i][1] : ST[i][2]);

/** 스티커 그림 요소(색 배경 + 큰 이모지 + 한 줄 문구) */
export function stickerEl(i) {
  const hue = HUES[i % HUES.length];
  return h('div', { class: 'sticker', role: 'img', 'aria-label': caption(i), dataset: { st: pad(i + 1) }, style: `--sh:${hue}` },
    h('span', { class: 'sticker-em', 'aria-hidden': 'true', text: ST[i][0] }),
    h('span', { class: 'sticker-cap', text: caption(i) }));
}
/** 받은편지함 미리보기용 문구 */
export const previewText = (text) => (parseSticker(text) >= 0 ? `🖼 ${t('emo.sticker')}` : text);

/**
 * 입력창 위에 펼쳐지는 패널. onText(문구): 입력창에 넣기, onSticker(토큰): 바로 보내기
 */
export function emoPanel({ onText, onSticker }) {
  const tabs = [['qm', t('emo.tabQuick')], ['tx', t('emo.tabText')], ['st', t('emo.tabSticker')]];
  const body = h('div', { class: 'emo-body' });
  const bar = h('div', { class: 'emo-tabs', role: 'tablist' });
  const paint = (k) => {
    [...bar.children].forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === k)));
    body.dataset.k = k;
    if (k === 'qm') body.replaceChildren(...Array.from({ length: 20 }, (_, n) => h('button', { type: 'button', class: 'emo-q', dataset: { q: n + 1 }, text: t(`qm.${n + 1}`), onclick: () => onText(t(`qm.${n + 1}`)) })));
    if (k === 'tx') body.replaceChildren(...TEXT_EMOTICONS.map((x) => h('button', { type: 'button', class: 'emo-t', text: x, onclick: () => onText(x) })));
    if (k === 'st') body.replaceChildren(...ST.map((_, n) => h('button', { type: 'button', class: 'emo-s', 'aria-label': caption(n), dataset: { s: n + 1 }, onclick: () => onSticker(stickerToken(n)) }, stickerEl(n))));
  };
  tabs.forEach(([k, label]) => bar.append(h('button', { type: 'button', role: 'tab', class: 'emo-tab', dataset: { k }, text: label, onclick: () => paint(k) })));
  paint('qm');
  return h('div', { class: 'emo-panel', hidden: true }, bar, body);
}
