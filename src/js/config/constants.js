// 튜닝 가능한 모든 상수는 여기 한 곳에 모은다. (CPU/메모리/네트워크 예산의 근거)

export const GEO = {
  STORE_PRECISION: 6, // 서버에 저장하는 geohash 길이: ≈1.2km × 0.6km 격자 (정확한 좌표는 저장 안 함)
  PER_CELL_LIMIT: 60, // 격자(prefix) 하나당 최대 읽기 수 → 쿼리 1회 최악 9 × 60 = 540건
};

export const RADII_M = [1000, 3000, 5000, 10000, 20000];
export const DEFAULT_RADIUS_M = 5000;

export const LIMITS = {
  MAX_RESULTS: 60, // 화면/메모리에 올리는 최대 사용자 수
  STALE_MS: 15 * 60 * 1000, // 이보다 오래 갱신 없는 위치는 숨김
  NAME_MAX: 20,
  BIO_MAX: 80,
  MSG_MAX: 500,
  MAX_INTERESTS: 5,
  CHAT_HISTORY: 50, // 채팅방 진입 시 불러오는 메시지 수
  CHAT_DOM_MAX: 200, // 채팅 DOM 노드 상한(오래된 것부터 제거)
  WAVE_COOLDOWN_MS: 10 * 60 * 1000, // 같은 상대에게 다시 인사 가능한 간격 (Rules와 동일해야 함)
  MAP_MARKERS_MAX: 60,
};

export const POLL = {
  BASE_MS: 20 * 1000, // 근처 목록 폴링 주기 (리스너 대신 폴링 → 대역폭/메모리 절약)
  MAX_MS: 4 * 60 * 1000, // 실패 시 지수 백오프 상한
  MANUAL_MIN_MS: 3000, // 수동 새로고침 최소 간격
  RADIUS_DEBOUNCE_MS: 350,
  MOVE_DEBOUNCE_MS: 2000,
};

export const LOC = {
  MIN_MOVE_M: 150, // 이보다 적게 움직이면 위치 변경으로 보지 않음
  MAX_SILENCE_MS: 120 * 1000,
  CELL_SLACK_M: 700, // 격자 중심 기준 거리의 오차 허용치 (p6 격자 반대각선의 절반)
};

export const PRESENCE = {
  MIN_INTERVAL_MS: 60 * 1000, // 이동으로 인한 위치 업로드 최소 간격
  HEARTBEAT_MS: 90 * 1000, // 가만히 있어도 이 주기로 생존 신호(국가별 접속자 60초와 비슷하게 — 한쪽만 오래 비는 일을 줄인다)
};

export const PRESETS = [
  { id: 'jakarta', name: 'Jakarta', lat: -6.2088, lng: 106.8456 },
  // 자카르타 광역권/동네(대략적인 중심점. 실제 주소가 아님 — 근처 발견 기준 위치로만 사용)
  { id: 'scbd', name: 'SCBD', lat: -6.2245, lng: 106.8095 },
  { id: 'sudirman', name: 'Sudirman', lat: -6.2150, lng: 106.8200 },
  { id: 'kuningan', name: 'Kuningan', lat: -6.2300, lng: 106.8330 },
  { id: 'senopati', name: 'Senopati', lat: -6.2300, lng: 106.8070 },
  { id: 'kemang', name: 'Kemang', lat: -6.2615, lng: 106.8140 },
  { id: 'blokm', name: 'Blok M', lat: -6.2442, lng: 106.7986 },
  { id: 'menteng', name: 'Menteng', lat: -6.1960, lng: 106.8300 },
  { id: 'kelapagading', name: 'Kelapa Gading', lat: -6.1575, lng: 106.9055 },
  { id: 'pik', name: 'PIK', lat: -6.1100, lng: 106.7400 },
  { id: 'cibubur', name: 'Cibubur', lat: -6.3700, lng: 106.8950 },
  { id: 'tangerang', name: 'Tangerang', lat: -6.1783, lng: 106.6319 },
  { id: 'bekasi', name: 'Bekasi', lat: -6.2383, lng: 106.9756 },
  { id: 'depok', name: 'Depok', lat: -6.4025, lng: 106.7942 },
  { id: 'bogor', name: 'Bogor', lat: -6.5950, lng: 106.8166 },
  { id: 'bandung', name: 'Bandung', lat: -6.9175, lng: 107.6191 },
  { id: 'seoul', name: 'Seoul', lat: 37.5665, lng: 126.978 },
  { id: 'busan', name: 'Busan', lat: 35.1796, lng: 129.0756 },
];

export const EMOJIS = ['😀', '😎', '🥰', '🤓', '🦊', '🐱', '🐼', '🐯', '🦄', '🌸', '🔥', '🍀', '🐧', '🐶', '🐰', '🦁', '🐨', '🐸', '🍉', '🌈', '⭐', '🎧', '☕', '🎲'];

export const INTERESTS = [
  { id: 'cafe', label: '카페', icon: '☕' },
  { id: 'run', label: '러닝', icon: '🏃' },
  { id: 'hike', label: '등산', icon: '🥾' },
  { id: 'food', label: '맛집', icon: '🍜' },
  { id: 'board', label: '보드게임', icon: '🎲' },
  { id: 'movie', label: '영화', icon: '🎬' },
  { id: 'music', label: '음악', icon: '🎧' },
  { id: 'book', label: '독서', icon: '📚' },
  { id: 'photo', label: '사진', icon: '📷' },
  { id: 'gym', label: '운동', icon: '🏋️' },
  { id: 'travel', label: '여행', icon: '✈️' },
  { id: 'lang', label: '언어교환', icon: '💬' },
  { id: 'pet', label: '반려동물', icon: '🐶' },
  { id: 'game', label: '게임', icon: '🎮' },
  { id: 'cook', label: '요리', icon: '🍳' },
  { id: 'art', label: '그림', icon: '🎨' },
];
export const INTEREST_BY_ID = Object.fromEntries(INTERESTS.map((x) => [x.id, x]));

export const REPORT_REASONS = ['fake', 'impersonate', 'spam', 'unwanted', 'harass', 'inappropriate', 'scam', 'threat', 'sexual', 'suspicious', 'other']; // v5.6.0 확장(예전 'profile' 은 기록으로만 남음) // 서버에는 이 id 가 저장된다(언어 무관). 라벨은 i18n rr.*

// ───── v2: 위치 공유 ─────
// 기간 키 → 지속시간(ms). 'until' = 중지할 때까지(x = -1). 규칙의 최대값(8시간+1분)과 맞춰야 한다.
export const SHARE_DURATIONS = {
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '8h': 8 * 60 * 60 * 1000,
  until: -1,
};
export const SHARE = {
  MIN_INTERVAL_MS: 10 * 1000, // 서버 쓰기 최소 간격
  HEARTBEAT_MS: 60 * 1000, // 가만히 있어도 이 주기로 갱신(신선도 유지)
  MIN_MOVE_M: 25, // 이만큼 움직여야 즉시 갱신
  LIVE_MS: 2 * 60 * 1000, // 이내 → live
  RECENT_MS: 15 * 60 * 1000, // 이내 → recent, 초과 → last known
};
export const FRIEND_LIMITS = { MAX_FRIENDS: 200, USERNAME_RE: /^[a-z0-9_]{3,20}$/ };

// ───── v3: 호환성 추천 / 프로필 확장 ─────
export const LANGUAGES = [
  { id: 'id', label: 'Bahasa Indonesia' },
  { id: 'en', label: 'English' },
  { id: 'ko', label: '한국어' },
  { id: 'ja', label: '日本語' },
  { id: 'zh', label: '中文' },
];
// 사용자가 자발적으로, 만료 시간과 함께 공개하는 활동 상태. open=true 는 "만날 의향이 있음"
export const STATUSES = [
  { id: 'avail', icon: '🙋', open: true },
  { id: 'coffee', icon: '☕', open: true },
  { id: 'dinner', icon: '🍽️', open: true },
  { id: 'explore', icon: '🧭', open: true },
  { id: 'shop', icon: '🛍️', open: true },
  { id: 'sport', icon: '🏃', open: true },
  { id: 'travel', icon: '✈️', open: true },
  { id: 'langex', icon: '🗣️', open: true }, // v3.4.0: 만남 목적이 분명한 상태
  { id: 'walk', icon: '🚶', open: true },
  { id: 'newbie', icon: '🌱', open: true },
  { id: 'work', icon: '💻', open: false },
  { id: 'relax', icon: '🛋️', open: false },
  { id: 'na', icon: '⛔', open: false },
];
export const STATUS_BY_ID = Object.fromEntries(STATUSES.map((x) => [x.id, x]));
export const STATUS_DURATIONS = { '1h': 3600000, '4h': 4 * 3600000, '24h': 24 * 3600000 };
export const MAX_LANGS = 5;
// 초기 가중치(설정 가능). 데이터가 없는 항목은 제외하고 남은 가중치로 정규화한다.
// v4.0.0 Match 2.0 (제안 가중치 합 100): 공통 관심사 25 · 활동 성향 20 · 언어/문화 15 · 친구 목적 15 · 활동 시간 10(시간대 6 + 지금 상태 4) · 거리 10 · 반응(온디바이스 학습) 5.
// 초기 설계값이며 실제 사용자 반응 데이터로 조정해야 한다.
export const COMPAT_WEIGHTS = { interests: 25, style: 20, language: 15, purpose: 15, time: 6, activity: 4, distance: 10, reaction: 5 };
// 관심사 → 활동 성향(밖에서 움직이는 / 함께 먹고 노는 / 혼자 또는 창작·문화)
export const INTEREST_STYLE = { run: 'move', hike: 'move', gym: 'move', travel: 'move', pet: 'move', photo: 'move', cafe: 'social', food: 'social', board: 'social', game: 'social', lang: 'social', music: 'culture', art: 'culture', cook: 'culture', book: 'culture', movie: 'culture' };
export const SORTS = ['closest', 'recommended', 'interests', 'recent', 'country'];

// ───── v3.3.2: 국가별 접속자 ─────
// ISO 3166-1 alpha-2 (249). 국가명은 i18n 키 `cty.XX` (5개 언어), 국기는 코드에서 계산.
export const COUNTRY_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
export const COUNTRY_ALL = 'ALL'; // "전체 국가" 선택값(서버에는 저장하지 않는 조회 범위)
export const COUNTRY_RE = /^[A-Z]{2}$/;
export const COUNTRY_LIMITS = {
  MAX_RESULTS: 100, // 한 번에 불러오는 접속자 상한
  STALE_MS: 5 * 60 * 1000, // 이보다 오래 하트비트가 없으면 목록에서 숨김
  HEARTBEAT_MS: 60 * 1000,
  POLL_MS: 30 * 1000,
};

// ───── v3.14.0: 전화 인증 ─────
export const PHONE = {
  RE: /^\+[1-9][0-9]{7,14}$/, // E.164
  CODE_RE: /^[0-9]{6}$/,
  DEMO_CODE: '123456', // 데모 모드 전용 인증번호
  REQUIRE_FOR_WAVE: false, // true 면 전화 인증을 마친 사람만 인사/채팅 요청을 보낼 수 있다(운영 정책에 맞게 켜기)
};

// ───── v3.3.2: 성별 · 사진 아바타 ─────
export const GENDERS = ['m', 'f']; // 필수 선택. 저장값은 'm'|'f' (Rules 의 ^[mf]$ 와 동일)
/** v6.12.8: 채팅 이미지 — 긴 변 480px JPEG, base64 6만 자 이하(RTDB 메시지에 직접 담음). 규칙 상한은 7만 자 */
export const CHAT_IMG = { MAX_PX: 480, MAX_CHARS: 60000, RULE_MAX: 70000, MAX_INPUT_BYTES: 12 * 1024 * 1024 };
export const PHOTO = {
  MAX_BYTES: 500 * 1024, // 업로드 원본 최대 크기(500KB). 이보다 크면 거절
  TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  PX: 192, // 가운데 정사각형으로 잘라 192×192 로 줄여 저장
  MAX_CHARS: 60000, // 저장되는 data URI 최대 길이 (Rules 와 동일해야 함)
};
export const PHOTO_CODE_RE = /^p[0-9a-z]{7}$/; // 프로필 e 필드가 사진을 가리키는 표식(8자 이내 → 기존 Rules 그대로)

// ───── v3.4.0: 안전 · 만남 ─────
// 신고에 함께 기록하는 검토용 컨텍스트 한도와 클라이언트 측 스팸 방지(서버 규칙이 최종 방어선)
export const REPORT = { MAX_MSGS: 5, MSG_CHARS: 100, MAX_PER_WINDOW: 3, WINDOW_MS: 10 * 60 * 1000, BIO_CHARS: 80 };
// 채팅 만남 제안 카드
export const MEET = { PLACE_MAX: 40, NOTE_MAX: 80, MAX_AHEAD_MS: 60 * 24 * 3600000, COORD_DIGITS: 3 };
// 지도 클러스터: 화면에서 이 픽셀 안에 겹치는 마커는 하나로 묶는다
export const MAP_CLUSTER = { CELL_PX: 64 };

// ───── v3.5.0: 그룹 대화 ─────
export const MAX_GROUP_INVITES = 6; // 한 번에 초대할 수 있는 인원(방 전체 상한은 규칙에서 8명)

// ───── v3.15.0: 설치(PWA)·알림 ─────
export const PUSH = {
  // Firebase 콘솔 → 프로젝트 설정 → 클라우드 메시징 → 웹 푸시 인증서(공개 키)를 넣으면 FCM 푸시가 켜진다. 비어 있으면 '앱이 열려 있을 때' 알림만 동작.
  VAPID_KEY: '',
  PREF_KEY: 'notif.on', // localStorage: 사용자가 알림을 켰는지
};

// ───── v3.18.0: 음성 통화(WebRTC) ─────
export const VOICE = {
  // STUN 만 기본 제공. 대칭형 NAT/일부 이동통신망에서는 TURN 서버가 필요하다 → 운영 시 아래에 TURN 을 추가(자격 증명은 짧은 수명 토큰 권장).
  ICE_SERVERS: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
  RING_MS: 45000, // 상대가 받지 않으면 끊는 시간 / 수신 알림 유효 시간
  CONNECT_MS: 20000, // 수락 후 연결 제한 시간
};

// ───── v3.19.0: 동네 모임 ─────
export const EVENTS = {
  TITLE_MAX: 30, PLACE_MAX: 40, DESC_MAX: 150,
  CAP_MIN: 2, CAP_MAX: 8, // 그룹 대화방 상한(8명, 규칙)과 같다
  MAX_AHEAD_MS: 14 * 24 * 3600000, // 최대 2주 뒤까지
  GRACE_MS: 2 * 3600000, // 시작 후 2시간까지 목록에 남김
  MAX_ACTIVE_PER_HOST: 3,
};

// ───── v3.20.0: 안전 약속(도착·귀가 알림) · SOS ─────
export const SAFETY = {
  MAX_TRUSTED: 3, ARRIVE_M: 150, LATE_MS: 3 * 3600000, // 약속 시각 +3시간 안에 귀가 확인이 없으면 안전 연락처에 알림
  CHECK_MS: 60000, SOS_COOLDOWN_MS: 30000, PLACE_MAX: 40,
  KINDS: ['start', 'arrive', 'home', 'late', 'sos', 'fine'],
};

// ───── v3.23.0: 프로필 질문 카드 ─────
export const QCARD = { IDS: ['q1', 'q2', 'q3', 'q4', 'q5'], ANSWER_MAX: 50 };

// ───── v3.21.0: 안부 확인 ─────
export const CHECKIN = { QUIET_MS: 2 * 24 * 3600000, MIN_GAP_MS: 3600000 }; // 2일 넘게 안부가 없으면 '조용해요' 표시

/** v5.7.0 신규 계정 제한: 가입 후 24시간 동안 인사 횟수 제한 + 연락처·링크 전송 금지(클라이언트 정책) */
export const NEWBIE = { WINDOW_MS: 24 * 60 * 60 * 1000, MAX_WAVES: 5 };
