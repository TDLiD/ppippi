/** v6.13.0: 도배 방지 — 10초에 8통 초과 또는 0.5초 이내 연속 전송은 잠깐 멈춘다(정상 대화에는 영향 없음). 화면 쪽 안내용이며 서버 규칙을 대체하지 않는다 */
const sendTimes = [];
export function spamOk(now = Date.now(), times = sendTimes) {
  while (times.length && now - times[0] > 10000) times.shift();
  if (times.length >= 8 || (times.length && now - times[times.length - 1] < 500)) return false;
  times.push(now); return true;
}
/** 전송이 실패했으면 방금 센 한 통을 취소한다(재시도가 막히지 않게) */
export function spamUndo(times = sendTimes) { times.pop(); }
