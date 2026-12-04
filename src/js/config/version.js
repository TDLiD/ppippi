// 앱 버전 단일 출처(Single Source of Truth).
// 화면 상단 버전 표시, 디버그 오버레이, 문서가 모두 이 값을 따른다.
// 버전을 올릴 때: 이 파일 + index.html(정적 표기, ?v= 캐시 버스터) + package.json
// tests/unit/core.test.mjs 가 세 곳의 일치 여부를 검사한다.
export const APP_NAME = 'ppippi';
export const VERSION = '3.1.0-alpha.1';
export const BUILD_DATE = '2026-12-04';
export const CODENAME = 'desk-compass';
