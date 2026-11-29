#!/usr/bin/env bash
# The mobile app in a browser, next to the usual dev server for phones.
# The app calls /api on this dev server, which forwards to the backend
# (see metro.config.js), so the browser needs no CORS headers.
# Run through pnpm (`pnpm --filter @repo/mobile dev:web`), which finds expo.
set -euo pipefail

PORT="${PORT:-8082}"

EXPO_PUBLIC_API_URL="http://localhost:$PORT/api" exec expo start --web --port "$PORT"
