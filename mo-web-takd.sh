#!/usr/bin/env bash
set -euo pipefail

DIR="/home/minh/20-hoc-tap/03-dai-hoc/on-thi/web-luyen-thi-takd"
PORT="${1:-8767}"
URL="http://127.0.0.1:${PORT}/"

if ! ss -ltn | grep -q ":${PORT} "; then
  nohup python3 -m http.server "${PORT}" --bind 127.0.0.1 --directory "${DIR}" >/tmp/takd_oolong_${PORT}.log 2>&1 &
  sleep 0.6
fi

echo "Web Luyện Thi Tiếng Anh Kinh Doanh (Trà Sữa Oolong) đang chạy tại: ${URL}"
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "${URL}" >/dev/null 2>&1 &
fi
