#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo 'Instaleaza Node.js 22 LTS, apoi ruleaza din nou acest fisier.' >&2
  exit 1
fi
npm ci --no-audit --no-fund
npm run sync
echo 'Pregatire terminata. Deschide android in Android Studio cu JDK 21 si SDK 35.'