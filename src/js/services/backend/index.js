// 백엔드 선택기. 모든 백엔드는 동일한 인터페이스를 구현한다 (docs/ARCHITECTURE.md "Backend 계약" 참고).
//   Firebase 설정이 있으면 → firebase.js,  없거나 ?demo 파라미터가 있으면 → demo.js
// 설정이 있는데 Firebase 로딩이 실패하면 데모로 몰래 대체하지 않고 오류를 그대로 올린다.

import { isFirebaseConfigured } from '../../config/firebase-config.js';

export async function createBackend() {
  const params = new URLSearchParams(location.search);
  const forceDemo = params.has('demo');
  if (!forceDemo && isFirebaseConfigured()) {
    const { createFirebaseBackend } = await import('./firebase.js');
    return createFirebaseBackend();
  }
  const { createDemoBackend } = await import('./demo.js');
  const n = Number(params.get('demo'));
  return createDemoBackend({ count: Number.isFinite(n) && n > 0 ? Math.min(2000, n) : 24 });
}
