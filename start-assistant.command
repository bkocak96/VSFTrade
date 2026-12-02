#!/bin/bash
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

chmod -R u+w . 2>/dev/null || true
mkdir -p "public/uploads/discord" "public/uploads/pa" "public/uploads/scripts"

if [ "$(uname)" = "Darwin" ] && [ -f "scripts/set-mac-icon.js" ] && command -v node >/dev/null 2>&1; then
  if ! xattr "$0" 2>/dev/null | grep -q "com.apple.ResourceFork" || { [ -f "$HOME/Desktop/VSFTrade.command" ] && ! xattr "$HOME/Desktop/VSFTrade.command" 2>/dev/null | grep -q "com.apple.ResourceFork"; }; then
    node scripts/set-mac-icon.js >/dev/null 2>&1 || true
  fi
fi

check_port() {
  nc -z 127.0.0.1 "$1" >/dev/null 2>&1
}

# 1. Ensure Local PostgreSQL (Port 54321) is running
if ! check_port 54321; then
  echo "[1/2] Starting local PostgreSQL database..."
  nohup npx prisma dev -n vsftrade --db-port 54321 >/dev/null 2>&1 &
  for i in {1..30}; do
    sleep 1
    if check_port 54321; then
      break
    fi
  done
fi

# 2. Ensure Next.js Web Server (Port 3000) is running
if ! check_port 3000; then
  echo "[2/2] Starting Next.js web server..."
  nohup npm run dev >/dev/null 2>&1 &
  for i in {1..35}; do
    sleep 1
    if check_port 3000; then
      break
    fi
  done
fi

# 3. Verify API + DB connection is warm (200 OK JSON array) and auto-restore database.json if DB is empty before opening browser
for i in {1..20}; do
  resp=$(curl -s -f --max-time 4 "http://localhost:3000/api/tech-analysis" || true)
  if echo "$resp" | grep -q '^\s*\['; then
    if [ "$resp" = "[]" ]; then
      if [ -f "database.json" ]; then
        curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"database.json" >/dev/null 2>&1 || true
      elif [ -f "backups/latest-backup.json" ]; then
        curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"backups/latest-backup.json" >/dev/null 2>&1 || true
      fi
    fi
    break
  fi
  sleep 1
done

# 4. Launch VSF // Trade in Standalone Desktop App Mode (Chrome -> Edge -> Brave -> default browser fallback)
APP_URL="http://localhost:3000"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$APP_URL" --window-size=1480,920
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$APP_URL" --window-size=1480,920
elif [ -d "/Applications/Brave Browser.app" ]; then
  open -na "Brave Browser" --args --app="$APP_URL" --window-size=1480,920
else
  open "$APP_URL"
fi
