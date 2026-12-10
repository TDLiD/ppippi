// 단위 테스트는 한국어 화면을 기준으로 한다. v5.6.12: 기본 언어가 접속 지역(시간대) 기준이라 시간대도 서울로 고정한다.
process.env.TZ = 'Asia/Seoul';
Object.defineProperty(globalThis, 'navigator', { value: { language: 'ko-KR' }, configurable: true });
