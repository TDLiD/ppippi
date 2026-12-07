#!/usr/bin/env bash
# 배포/공유용 묶음 만들기: .git · node_modules · 테스트 산출물 · 임시 파일을 제외하고 tar.gz 로 묶는다.
# 사용: bash scripts/pack.sh  →  ../ppippi-<버전>.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."
VER=$(node -p "require('./package.json').version")
OUT="../ppippi-${VER}.tar.gz"
tar --exclude='.git' --exclude='node_modules' --exclude='.firebase' --exclude='tests/e2e/out' --exclude='*.log' --exclude='.DS_Store' --exclude='Thumbs.db' -czf "$OUT" -C .. "$(basename "$PWD")"
echo "created $OUT ($(du -h "$OUT" | cut -f1))"
tar -tzf "$OUT" | grep -E '(^|/)\.git(/|$)' && { echo "ERROR: .git included" >&2; exit 1; } || echo "ok: no .git inside"
