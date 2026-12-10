@echo off
rem ppippi: 네이버 뉴스 캐시 갱신 (작업 스케줄러가 30분마다 실행). 키 파일은 저장소 밖에 둔다.
set "GOOGLE_APPLICATION_CREDENTIALS=C:\Users\user\Desktop\keys\ppippi-key.json"
set "FIREBASE_DATABASE_URL=https://ppippi-b67b0-default-rtdb.asia-southeast1.firebasedatabase.app"
cd /d "C:\Users\user\Desktop\Cursor\Gemini\Result\ppippi\functions"
node scripts\refresh-news.js >> "%TEMP%\ppippi-news.log" 2>&1
