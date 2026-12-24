#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${AGENT_CHAT_REPO_URL:-https://github.com/TsichiChang/agent-chat.git}"
BRANCH="${AGENT_CHAT_BRANCH:-main}"
DEFAULT_DIR="${AGENT_CHAT_DIR:-$HOME/.local/share/raycast-agent-chat}"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Error: Agent Chat is a macOS Raycast extension." >&2
  exit 1
fi

for cmd in node npm; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: '$cmd' is required. Please install Node.js 22+ first (e.g. brew install node)." >&2
    exit 1
  fi
done

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [[ "$NODE_MAJOR" -lt 22 ]]; then
  echo "Error: Node.js 22+ is required (found $(node -v))." >&2
  exit 1
fi

is_local_repo() {
  local dir="$1"
  [[ -f "$dir/package.json" ]] && grep -q '"name"[[:space:]]*:[[:space:]]*"agent-chat"' "$dir/package.json"
}

TARGET_DIR=""
SCRIPT_SOURCE="${BASH_SOURCE[0]:-}"
if [[ -n "$SCRIPT_SOURCE" && -f "$SCRIPT_SOURCE" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "$SCRIPT_SOURCE")" && pwd)"
  if is_local_repo "$SCRIPT_DIR"; then
    TARGET_DIR="$SCRIPT_DIR"
  fi
fi

IS_UPDATE=0
if [[ -n "$TARGET_DIR" ]]; then
  echo "Building local Agent Chat repository at: $TARGET_DIR"
  cd "$TARGET_DIR"
else
  if ! command -v git >/dev/null 2>&1; then
    echo "Error: 'git' is required to download Agent Chat." >&2
    exit 1
  fi

  TARGET_DIR="$DEFAULT_DIR"
  if [[ -d "$TARGET_DIR/.git" ]]; then
    IS_UPDATE=1
    echo "Updating Agent Chat in: $TARGET_DIR"
    git -C "$TARGET_DIR" fetch --depth 1 origin "$BRANCH"
    git -C "$TARGET_DIR" checkout "$BRANCH"
    git -C "$TARGET_DIR" pull --ff-only origin "$BRANCH"
  elif [[ -e "$TARGET_DIR" ]]; then
    echo "Error: '$TARGET_DIR' exists and is not a git repository. Set AGENT_CHAT_DIR to another path." >&2
    exit 1
  else
    echo "Cloning Agent Chat into: $TARGET_DIR"
    mkdir -p "$(dirname "$TARGET_DIR")"
    git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$TARGET_DIR"
  fi
  cd "$TARGET_DIR"
fi

echo "Installing dependencies..."
npm ci

is_raycast_running() {
  [[ -n "$(/usr/bin/lsappinfo find bundleid=com.raycast.macos 2>/dev/null || true)" ]]
}

register_and_build_in_raycast() {
  node -e '
const { spawn } = require("node:child_process");

const child = spawn("./node_modules/.bin/ray", ["develop"], {
  stdio: ["ignore", "pipe", "pipe"],
});

const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "");
let buffer = "";
let state = "building"; // "building" | "stopping" | "failed"
let stopTimer = null;

const finish = (nextState, delayMs) => {
  if (state !== "building") return;
  state = nextState;
  stopTimer = setTimeout(() => {
    child.kill("SIGINT");
  }, delayMs);
};

const timeout = setTimeout(() => {
  console.error("Error: Timed out waiting for Raycast extension build.");
  finish("failed", 0);
}, 120000);

const onChunk = (stream, chunk) => {
  stream.write(chunk);
  buffer += stripAnsi(chunk.toString("utf8"));
  if (buffer.includes("built extension successfully")) {
    finish("stopping", 1500);
  } else if (buffer.includes("build failed")) {
    finish("failed", 0);
  }
  if (buffer.length > 8192) {
    buffer = buffer.slice(-4096);
  }
};

child.stdout.on("data", (chunk) => onChunk(process.stdout, chunk));
child.stderr.on("data", (chunk) => onChunk(process.stderr, chunk));

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    state = "failed";
    child.kill("SIGINT");
  });
}

child.on("close", (code) => {
  clearTimeout(timeout);
  if (stopTimer) clearTimeout(stopTimer);
  if (state === "stopping") {
    process.exit(0);
  }
  process.exit(code || 1);
});
'
}

REGISTERED_IN_RAYCAST=0
if is_raycast_running; then
  echo "Building and registering Agent Chat in Raycast..."
  register_and_build_in_raycast
  REGISTERED_IN_RAYCAST=1
else
  echo "Building Raycast extension (Raycast is not running)..."
  npm run build
fi

echo ""
echo "Agent Chat built successfully!"
echo "Extension directory: $TARGET_DIR"
if [[ "$REGISTERED_IN_RAYCAST" -eq 1 ]]; then
  if [[ "$IS_UPDATE" -eq 1 ]]; then
    echo "Update complete. The new build is active in Raycast immediately."
  else
    echo "Agent Chat has been registered in Raycast automatically."
    echo ""
    echo "Next steps (first-time setup):"
    echo "  1. Open Raycast Settings -> Extensions -> Agent Chat"
    echo "  2. Choose your Provider & enter your API Key (or leave empty for local Ollama)."
    echo ""
    echo "No background terminal is needed. Re-run this script anytime to update."
  fi
else
  echo ""
  echo "Raycast was not running during installation, so the extension could not be auto-registered."
  echo "Next steps:"
  echo "  1. Start Raycast."
  echo "  2. Re-run this script (recommended) so it registers Agent Chat automatically."
  echo "     Or run 'Import Extension' on: $TARGET_DIR"
  echo "     and then run 'npm run build' in that folder AFTER importing."
  echo "  3. Open Raycast Settings -> Extensions -> Agent Chat and choose your Provider & API Key."
fi
