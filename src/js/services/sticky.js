// 접속자 목록 '깜빡임' 방지: 서버 조회 결과에서 잠깐 빠진 사람을 짧은 유예 시간 동안 이전 행으로 유지한다.
// 모바일 연결이 순간 끊기면 서버가 onDisconnect 로 그 사람의 노드를 지우고, 다시 붙은 뒤 하트비트(60~90초)에 다시 올라온다.
// 그 사이 다른 사람(PC) 화면에서는 사라졌다 나타나는 것처럼 보인다. 순수 함수라 네트워크 없이 테스트한다.
export const STICKY_GRACE_MS = 75 * 1000;

/**
 * prev: 직전에 화면에 쓰던 행 배열, next: 이번 조회 결과, missing: Map(uid→처음 빠진 시각)(호출 간 유지)
 * 행은 {uid,t}. 이번에 없고 · 유예 안이고 · 마지막 하트비트(t)가 staleMs 안이면 이전 행을 그대로 포함한다.
 */
export function mergeSticky(prev, next, missing, now, { graceMs = STICKY_GRACE_MS, staleMs = Infinity } = {}) {
  const have = new Set(next.map((r) => r.uid));
  const out = next.slice();
  for (const r of prev) {
    if (have.has(r.uid)) { missing.delete(r.uid); continue; }
    const since = missing.get(r.uid) ?? now; missing.set(r.uid, since);
    if (now - since <= graceMs && now - r.t <= staleMs) out.push(r);
  }
  for (const k of [...missing.keys()]) if (!have.has(k) && !prev.some((r) => r.uid === k)) missing.delete(k); // 이미 목록에서 사라진 항목 정리
  return out;
}
