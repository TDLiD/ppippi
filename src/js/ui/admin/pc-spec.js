// v6.12.4: '서버 필요 작업 → PC PowerShell 명령' 순수 함수(DOM 없음, 단위 테스트 대상). 서비스 계정 키는 이 PC 에만 있고, 명령의 UID 는 형식을 검사한 값만 쓴다.
import { firebaseConfig } from '../../config/firebase-config.js';

export const UID_RE = /^[A-Za-z0-9_-]{6,40}$/;
const KEY_PATH = 'C:\\Users\\user\\Desktop\\keys\\ppippi-key.json'; // docs/PURGE_GUESTS.md 와 같은 경로(비밀 아님: 파일 위치일 뿐). 다르면 바꿔 붙여 넣는다.

export const envBlock = () => [
  'cd functions',
  `$env:GOOGLE_APPLICATION_CREDENTIALS="${KEY_PATH}"`,
  `$env:GCLOUD_PROJECT="${firebaseConfig.projectId}"`,
  `$env:FIREBASE_DATABASE_URL="${firebaseConfig.databaseURL}"`,
].join('\n');

/** 작업 → 명령 묶음. blocks: [{ step: 문구 키, cmd }] */
export function pcSpec(action, data = {}) {
  const uid = typeof data?.uid === 'string' && UID_RE.test(data.uid) ? data.uid : '';
  if (action === 'deleteMember') {
    const u = uid || '<UID>';
    return { kind: 'erase', danger: true, blocks: [
      { step: 'pc.env', cmd: envBlock() },
      { step: 'pc.preview', cmd: `$env:TARGET_UID="${u}"\nnpm run erase-member` },
      { step: 'pc.run', cmd: `npm run erase-member -- --confirm ${u}` },
    ] };
  }
  if (action === 'purgeGuests') {
    return { kind: 'purge', danger: true, blocks: [
      { step: 'pc.env', cmd: envBlock() },
      { step: 'pc.preview', cmd: 'npm run purge-guests -- --older-than 0' },
      { step: 'pc.runN', cmd: 'npm run purge-guests -- --older-than 0 --execute --confirm DELETE-<N>-GUESTS' },
    ] };
  }
  // 계정 정지·해제·세션 폐기, 관리자 지정, 알림 발송, 회원 생성 등: 전용 스크립트가 없으므로 '내 PC 관리자 서버'로 화면 버튼을 그대로 쓴다.
  return { kind: 'server', danger: false, blocks: [
    { step: 'pc.env', cmd: envBlock() },
    { step: 'pc.server', cmd: 'npm run admin-server' },
  ], note: 'pc.serverNote' };
}

