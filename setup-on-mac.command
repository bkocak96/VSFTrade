#!/bin/bash
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
PROJECT_DIR="$(pwd)"

if ! grep -q ".local/node/bin" "$HOME/.zshenv" 2>/dev/null; then
  echo 'export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"' >> "$HOME/.zshenv"
fi

chmod -R u+w . 2>/dev/null || true
chmod +x start-assistant.command setup-on-mac.command 2>/dev/null || true

echo "========================================================"
echo "  VSFTrade - macOS Local Setup"
echo "========================================================"

# 1. Check Node.js and install automatically if missing
if ! command -v node >/dev/null 2>&1; then
  echo "[1/6] Node.js not found, starting automatic installation..."
  if command -v brew >/dev/null 2>&1; then
    echo "Installing Node.js via Homebrew..."
    brew install node || true
  fi
  if ! command -v node >/dev/null 2>&1; then
    ARCH_RAW="$(uname -m)"
    if [ "$ARCH_RAW" = "arm64" ]; then
      NODE_ARCH="arm64"
    else
      NODE_ARCH="x64"
    fi
    NODE_VER="v22.14.0"
    NODE_URL="https://nodejs.org/dist/${NODE_VER}/node-${NODE_VER}-darwin-${NODE_ARCH}.tar.gz"
    echo "Downloading official Node.js LTS (${NODE_VER} - ${NODE_ARCH}) into $HOME/.local/node..."
    mkdir -p "$HOME/.local/node"
    curl -fsSL "$NODE_URL" | tar -xz -C "$HOME/.local/node" --strip-components=1
    export PATH="$HOME/.local/node/bin:$PATH"
  fi
  if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Failed to install Node.js automatically. Please check your internet connection."
    exit 1
  fi
  echo "Node.js ready: $(node -v)"
fi

# 2. Ensure .env file exists
if [ ! -f ".env" ]; then
  echo 'DATABASE_URL="postgres://postgres:postgres@localhost:54321/template1?sslmode=disable&pgbouncer=true&connection_limit=1"' > .env
  echo 'GEMINI_API_KEY=""' >> .env
fi

# Copy legacy root uploads/ folder into public/uploads/ if present
if [ -d "uploads" ]; then
  mkdir -p "public/uploads"
  cp -R uploads/* public/uploads/ 2>/dev/null || true
fi

# 3. Install dependencies
echo "[2/6] Installing application packages (npm install)..."
npm install

# 4. Start local PostgreSQL database and push schema
echo "[3/6] Starting local PostgreSQL database..."
if ! nc -z 127.0.0.1 54321 >/dev/null 2>&1; then
  nohup npx prisma dev -n vsftrade --db-port 54321 >/dev/null 2>&1 &
  for i in {1..30}; do
    sleep 1
    if nc -z 127.0.0.1 54321 >/dev/null 2>&1; then
      break
    fi
  done
fi

echo "[4/6] Generating Prisma client and pushing database schema..."
npx prisma generate
npx prisma db push

# 5. Create Desktop shortcut
echo "[5/6] Creating macOS Desktop shortcut and VSF // icon..."
DESKTOP_SHORTCUT="$HOME/Desktop/VSFTrade.command"
cat <<EOF > "$DESKTOP_SHORTCUT"
#!/bin/bash
export PATH="\$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:\$PATH"
cd "$PROJECT_DIR"
./start-assistant.command
EOF
chmod +x "$DESKTOP_SHORTCUT"

node scripts/set-mac-icon.js >/dev/null 2>&1 || true

# 6. Start web server and restore database.json if present
echo "[6/6] Starting web server and restoring database.json if present..."
./start-assistant.command

resp=$(curl -s -f --max-time 4 "http://localhost:3000/api/tech-analysis" || true)
if [ "$resp" = "[]" ]; then
  if [ -f "database.json" ]; then
    curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"database.json" >/dev/null 2>&1 && echo "Database (database.json) restored automatically!"
  elif [ -f "backups/latest-backup.json" ]; then
    curl -s -X POST "http://localhost:3000/api/backup" -H "Content-Type: application/json" --data-binary @"backups/latest-backup.json" >/dev/null 2>&1 && echo "Database (backups/latest-backup.json) restored automatically!"
  fi
fi

# 7. Sync historical BTCUSDT, EURUSD & XAUUSD candles in the background if missing
if [ -f "scripts/sync-btc-data.js" ] && [ -f "scripts/sync-fx-gold-data.js" ]; then
  echo "Checking and syncing historical BTCUSDT, EURUSD, and XAUUSD candles in the background..."
  nohup bash -c 'node scripts/sync-btc-data.js && node scripts/sync-fx-gold-data.js' >/dev/null 2>&1 &
fi

echo ""
echo "========================================================"
echo "  SETUP COMPLETE!"
echo "  VSFTrade is ready at http://localhost:3000"
echo "  Double-click 'VSFTrade.command' on your Desktop"
echo "  to launch the app at any time."
echo "========================================================"
