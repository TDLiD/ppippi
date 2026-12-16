// v6.12.8: 자주 쓰는 말 100개 → 입력하면 어울리는 이모티콘(스티커·이모지)을 입력창 위에 띄운다. 눌러서 보낸다.
// 항목: [키워드('|' 로 구분, 소문자), 이모지, 스티커 번호(0 기반, emoticons.js 의 ST 순서; -1 = 스티커 없음)]
// 스티커 번호: 0안녕 1반가워 2하하 3좋아요 4최고 5좋아 6짝짝짝 7감사 8죄송 9엉엉 10슬퍼 11어머 12글쎄 13졸려 14하암 15맛있 16식사 17차 18따뜻한차 19건배 20국수 21사과 22좋은아침 23주무세요 24날씨좋아 25비 26추워 27꽃구경 28단풍 29등산 30산책 31노래 32춤 33낚시 34사진 35선물 36생일 37축하 38꽃다발 39사랑 40편지 41전화 42약속 43여기 44가는중 45힘내 46행운 47친구 48만세 49멋져
export const SUGGEST = [
  ['안녕|하이|hello|halo|hi ', '👋', 0], ['반가|만나서|nice to meet|senang bertemu', '😊', 1], ['ㅎㅎ|하하|웃겨|haha|wkwk', '😄', 2], ['좋아요|좋네|굿|good|bagus', '👍', 5],
  ['최고|대박|짱|awesome|keren', '😍', 4], ['잘했|박수|브라보|bravo|짝짝', '👏', 6], ['감사|고마|땡큐|thanks|terima kasih', '🙏', 7], ['미안|죄송|sorry|maaf', '🙇', 8],
  ['슬퍼|슬프|눈물|ㅠㅠ|ㅜㅜ|sedih', '😭', 10], ['엉엉|울고|울었', '😢', 9], ['어머|세상에|깜짝|놀랐|wow', '😮', 11], ['글쎄|음…|고민|hmm', '🤔', 12],
  ['졸려|졸리|잠와|sleepy|ngantuk', '😴', 13], ['하품|피곤|피곤해|tired|capek', '🥱', 14], ['맛있|맛나|먹고싶|yummy|enak', '😋', 15], ['밥|식사|점심|저녁|끼니|makan', '🍚', 16],
  ['맛점|맛저|맛아', '🍱', 16], ['커피|카페|아메리카노|kopi|coffee', '☕', 17], ['차 한|녹차|따뜻한 차|tea|teh', '🍵', 18], ['술|건배|맥주|한잔|cheers|bir', '🍺', 19],
  ['국수|라면|면 먹|mie|noodle', '🍜', 20], ['과일|사과|apple|apel', '🍎', 21], ['좋은 아침|굿모닝|아침|selamat pagi|morning', '🌞', 22], ['잘 자|안녕히 주무|굿나잇|주무|selamat malam|good night', '🌙', 23],
  ['날씨|맑|화창|햇살|cuaca|sunny', '☀️', 24], ['비|우산|장마|hujan|rain', '🌧️', 25], ['추워|춥|추운|dingin|cold', '❄️', 26], ['꽃|벚꽃|봄|bunga|spring', '🌸', 27],
  ['단풍|가을|autumn|musim gugur', '🍁', 28], ['등산|산행|산에|hiking|gunung', '⛰️', 29], ['산책|걷기|걸어|jalan-jalan|stroll', '🚶', 30], ['노래|노래방|lagu|sing', '🎵', 31],
  ['춤|댄스|dance|menari', '💃', 32], ['낚시|fishing|mancing', '🎣', 33], ['사진|찰칵|인증샷|foto|photo', '📷', 34], ['선물|gift|hadiah', '🎁', 35],
  ['생일|생신|happy birthday|ulang tahun', '🎂', 36], ['축하|congrat|selamat ', '🎉', 37], ['꽃다발|부케|bouquet', '💐', 38], ['사랑|사랑해|love|cinta', '❤️', 39],
  ['보고싶|보고 싶|그리워|miss you|kangen', '🥺', 39], ['편지|메일|letter|surat', '💌', 40], ['전화|통화|call|telepon', '📞', 41], ['약속|시간 맞|만나요|janji|meet', '⏰', 42],
  ['여기|도착했|위치|di sini|here', '📍', 43], ['가는 중|가고 있|출발|on my way|otw', '🚌', 44], ['힘내|화이팅|파이팅|응원|semangat|cheer up', '💪', 45], ['행운|복 많이|good luck|semoga berhasil', '🍀', 46],
  ['친구|친하게|friend|teman', '🤝', 47], ['만세|야호|hooray|hore', '🙌', 48], ['멋져|멋있|쿨|cool|keren banget', '😎', 49], ['건강|아프|감기|몸조심|sehat|sick', '🤒', 45],
  ['운동|헬스|체조|olahraga|workout', '🏃', 30], ['잠|꿈|dream|mimpi', '💤', 13], ['배고|출출|lapar|hungry', '🍽️', 16], ['목마|물 한|음료|haus|thirsty', '🥤', 17],
  ['고기|삼겹|갈비|daging|meat', '🥩', 15], ['생선|회|초밥|ikan|sushi', '🍣', 15], ['김치|찌개|국밥|sup|soup', '🍲', 15], ['빵|케이크|디저트|roti|cake', '🍰', 15],
  ['치킨|닭|ayam|chicken', '🍗', 15], ['과자|간식|camilan|snack', '🍪', 15], ['와인|소주|막걸리|wine|anggur', '🍷', 19], ['눈 와|눈이|눈사람|salju|snow', '⛄', 26],
  ['바람|태풍|angin|wind', '🌬️', 26], ['더워|덥|무더|panas|hot', '🥵', 24], ['구름|흐림|흐려|mendung|cloudy', '☁️', 24], ['무지개|pelangi|rainbow', '🌈', 24],
  ['번개|천둥|petir|thunder', '⛈️', 25], ['바다|해변|파도|laut|beach', '🏖️', 33], ['여행|떠나|travel|liburan', '✈️', 44], ['차 막|교통|운전|macet|traffic', '🚗', 44],
  ['지하철|버스|기차|kereta|train', '🚆', 44], ['집|귀가|퇴근|pulang|home', '🏠', 44], ['출근|회사|일해|kerja|work', '💼', 45], ['공부|시험|공부해|belajar|study', '📚', 45],
  ['병원|약|obat|medicine', '💊', 45], ['쉬어|쉬는|휴식|istirahat|rest', '🛋️', 13], ['심심|지루|bosan|bored', '🥱', 14], ['외로|쓸쓸|kesepian|lonely', '🥲', 10],
  ['행복|기뻐|기쁘|bahagia|happy', '😁', 2], ['화나|짜증|열받|marah|angry', '😡', 12], ['걱정|불안|khawatir|worry', '😟', 12], ['괜찮|걱정마|tenang|its ok|it\'s ok', '🤗', 45],
  ['네|넵|그래요|응|ya |yes|ok', '🙆', 5], ['아니|싫어|안돼|tidak|no ', '🙅', 12], ['잠깐|기다려|tunggu|wait', '✋', 12], ['빨리|서둘러|cepat|hurry', '🏃', 44],
  ['오랜만|오랫만|lama tidak|long time', '🥹', 0], ['잘 지내|잘지내|어떻게 지|apa kabar|how are you', '🙂', 1], ['주말|토요일|일요일|akhir pekan|weekend', '🎈', 32], ['내일|다음에|besok|tomorrow', '📅', 42],
  ['오늘|지금|hari ini|today', '🕒', 42], ['저녁|야식|malam|dinner', '🌆', 16], ['점심|siang|lunch', '🥗', 16], ['아침 식|breakfast|sarapan', '🥐', 22],
  ['산|산이|계곡|등산로', '🏔️', 29], ['공원|꽃밭|taman|park', '🌳', 30], ['영화|극장|film|movie', '🎬', 31], ['책|독서|buku|book', '📖', 45],
  ['게임|놀이|game|main', '🎮', 2], ['음악|듣고|musik|music', '🎧', 31], ['반려|강아지|멍멍|anjing|dog', '🐶', 3], ['고양이|야옹|kucing|cat', '🐱', 3],
  ['잘 가|조심히|다음에 봐|dadah|bye', '👋', 0], ['수고|고생|capek ya|good job', '👏', 6], ['부탁|제발|tolong|please', '🙏', 7], ['사진 좋|예쁘|이쁘|cantik|pretty', '🥰', 3],
];
const NORM = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ');
const TABLE = SUGGEST.map(([k, emoji, st]) => ({ keys: k.split('|').filter(Boolean), emoji, st }));

/** 입력 글에서 어울리는 제안 최대 n개. 키워드 길이가 길수록·글 끝에 가까울수록 우선 */
export function suggest(text, n = 3) {
  const s = ` ${NORM(text)}`; if (s.trim().length < 1) return [];
  const hits = [];
  for (const e of TABLE) {
    let best = -1;
    for (const k of e.keys) {
      const kk = k.trim(); if (!kk) continue;
      // 한 글자 키워드(비·밥·네…)는 낱말의 시작일 때만 — '오네' 의 '네' 같은 우연한 일치를 막는다
      const at = kk.length === 1 ? s.lastIndexOf(` ${kk}`) + 1 : s.lastIndexOf(k.startsWith(' ') || k.endsWith(' ') ? k : kk);
      if (at > 0 || (at === 0 && kk.length > 1 && s.includes(kk))) best = Math.max(best, kk.length * 100 + at);
    }    if (best >= 0) hits.push({ ...e, score: best });
  }
  hits.sort((a, b) => b.score - a.score);
  const seen = new Set(); const out = [];
  for (const e of hits) { const key = `${e.emoji}|${e.st}`; if (seen.has(key)) continue; seen.add(key); out.push({ emoji: e.emoji, st: e.st }); if (out.length >= n) break; }
  return out;
}
