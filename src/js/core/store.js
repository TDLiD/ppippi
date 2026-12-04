// 초경량 상태 저장소. 불변 업데이트 + 키 단위 구독 + 마이크로태스크 배치 통지.
// 같은 틱에 여러 번 set() 해도 구독자는 1번만 호출된다.

export function createStore(initial) {
  let state = { ...initial };
  const subs = new Set();
  let changed = null;
  let scheduled = false;

  function flush() {
    const keys = changed;
    changed = null;
    if (!keys) return;
    for (const s of [...subs]) {
      if (!s.keys || s.keys.some((k) => keys.has(k))) s.fn(state, keys);
    }
  }

  return {
    get: () => state,
    set(patch) {
      let next = null;
      for (const k in patch) {
        if (!Object.is(state[k], patch[k])) {
          next ??= { ...state };
          next[k] = patch[k];
          (changed ??= new Set()).add(k);
        }
      }
      if (!next) return;
      state = next;
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(() => { scheduled = false; flush(); });
      }
    },
    /** keys: 관심 키 배열(null 이면 전체). 반환값: 구독 해제 함수 */
    subscribe(keys, fn) {
      const s = { keys, fn };
      subs.add(s);
      return () => subs.delete(s);
    },
  };
}
