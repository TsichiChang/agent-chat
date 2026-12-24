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

echo "Building Raycast extension..."
npm run build

echo ""
echo "Agent Chat built successfully!"
echo "Extension directory: $TARGET_DIR"
if [[ "$IS_UPDATE" -eq 1 ]]; then
  echo "Update complete. If you already imported this folder in Raycast, the new build is active immediately."
else
  echo ""
  echo "Next steps (first-time setup):"
  echo "  1. Open Raycast and run: Import Extension"
  echo "  2. Press Cmd+Shift+G in the picker and paste:"
  echo "     $TARGET_DIR"
  echo "  3. Open Raycast Settings -> Extensions -> Agent Chat and choose your Provider & API Key."
  echo ""
  echo "No background terminal is needed. Re-run this script anytime to update."
fi
