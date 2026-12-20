#!/usr/bin/env bash
# Starts the database and every dev server in a grid of panes:
#   shared   | backend
#   frontend | mobile | mobile-web
# mobile-web is the mobile app in a browser, on http://localhost:8082.
# - in iTerm: a new tab in the current window, split into the five panes
# - elsewhere: a tmux session with the five panes; running the script again
#   reattaches instead of starting a second one
set -euo pipefail

SESSION=minotaur
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

# `pnpm dev prod` uses DATABASE_URL_PROD from apps/backend/.env.
# `pnpm dev` and `pnpm dev dev` use DATABASE_URL from the caller or from .env.
case "${1:-dev}" in
  --pane | dev) ;;
  prod)
    DATABASE_URL="$(sed -n 's/^DATABASE_URL_PROD=//p' "$ROOT/apps/backend/.env")"
    if [ -z "$DATABASE_URL" ]; then
      echo "DATABASE_URL_PROD is not set in apps/backend/.env" >&2
      exit 1
    fi
    ;;
  *)
    echo "usage: pnpm dev [dev|prod]" >&2
    exit 1
    ;;
esac

# A DATABASE_URL set by the caller (e.g. `mprod pnpm dev`) or by `prod` is
# handed to every pane, because each pane is a fresh shell that would
# otherwise read .env.
ENV_PREFIX=""
if [ -n "${DATABASE_URL:-}" ]; then
  ENV_PREFIX="DATABASE_URL=$(printf '%q' "$DATABASE_URL") "
  SESSION=minotaur-prod
fi

# The command that starts a pane's service.
service_command() {
  if [ "$1" = "mobile-web" ]; then
    echo "pnpm --filter @repo/mobile dev:web"
  else
    echo "pnpm --filter @repo/$1 dev"
  fi
}

# Runs inside one iTerm pane: titles the pane, then starts its service.
# The title is set after the shell's own auto-title (oh-my-zsh) has run.
if [ "${1:-}" = "--pane" ]; then
  service="$2"
  printf '\033]0;%s\007' "$service"
  cd "$ROOT"
  # shellcheck disable=SC2046 # the command is split into words on purpose
  exec $(service_command "$service")
fi

docker compose -f "$ROOT/docker-compose.yml" up -d --wait

if [ "${TERM_PROGRAM:-}" = "iTerm.app" ]; then
  osascript - "$ROOT" "$ENV_PREFIX" <<'APPLESCRIPT'
on start(paneSession, root, envPrefix, service)
  tell application "iTerm"
    tell paneSession
      set name to service
      write text envPrefix & quoted form of (root & "/scripts/dev.sh") & " --pane " & service
    end tell
  end tell
end start

on run argv
  set root to item 1 of argv
  set envPrefix to item 2 of argv
  tell application "iTerm"
    tell current window
      set newTab to (create tab with default profile)
      set topLeft to current session of newTab
      tell topLeft to set topRight to (split vertically with default profile)
      tell topLeft to set bottomLeft to (split horizontally with default profile)
      tell topRight to set bottomRight to (split horizontally with default profile)
      tell bottomRight to set bottomFarRight to (split vertically with default profile)
    end tell
  end tell
  my start(topLeft, root, envPrefix, "shared")
  my start(topRight, root, envPrefix, "backend")
  my start(bottomLeft, root, envPrefix, "frontend")
  my start(bottomRight, root, envPrefix, "mobile")
  my start(bottomFarRight, root, envPrefix, "mobile-web")
end run
APPLESCRIPT
  exit 0
fi

if ! tmux has-session -t "$SESSION" 2>/dev/null; then
  # Commands are typed into a shell rather than run directly, so a crashed
  # server leaves its pane open with the error and a prompt to restart it.
  tmux new-session -d -s "$SESSION" -c "$ROOT"
  tmux split-window -t "$SESSION" -h -c "$ROOT"
  tmux split-window -t "$SESSION:0.0" -v -c "$ROOT"
  tmux split-window -t "$SESSION:0.2" -v -c "$ROOT"
  tmux split-window -t "$SESSION:0.3" -h -c "$ROOT"
  tmux select-layout -t "$SESSION" tiled
  # Each pane shows its service name in its top border; the servers may not rename it.
  tmux set-option -w -t "$SESSION" pane-border-status top
  tmux set-option -w -t "$SESSION" pane-border-format " #{pane_title} "
  tmux set-option -w -t "$SESSION" allow-set-title off
  pane=0
  for service in shared backend frontend mobile mobile-web; do
    tmux select-pane -t "$SESSION:0.$pane" -T "$service"
    tmux send-keys -t "$SESSION:0.$pane" "${ENV_PREFIX}$(service_command "$service")" C-m
    pane=$((pane + 1))
  done
fi

if [ -n "${TMUX:-}" ]; then
  tmux switch-client -t "$SESSION"
else
  tmux attach -t "$SESSION"
fi
