#!/usr/bin/env bash
# Installs glimpseui into the plugin directory on first use, makes sure its
# native helper is built, and prints the absolute path of the installed
# glimpseui package on stdout. Everything else goes to stderr so the agent can
# use stdout as-is.
#
# The plugin hosts copy the plugin from git without running npm, so the
# install has to happen lazily the first time the skill runs.
set -euo pipefail

ROOT=""
for candidate in "${CLAUDE_PLUGIN_ROOT:-}" "${CODEX_PLUGIN_ROOT:-}"; do
  if [[ -n "$candidate" && -f "$candidate/bin/glimpse-path.sh" ]]; then
    ROOT="$candidate"
    break
  fi
done
if [[ -z "$ROOT" ]]; then
  ROOT="$(cd "$(dirname "$0")/.." && pwd)"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "glimpse: node is not on PATH. Install Node.js 22+ and retry." >&2
  exit 1
fi

GLIMPSEUI_DIR="$ROOT/node_modules/glimpseui"
STAMP="$ROOT/node_modules/.glimpse-everything-installed"

needs_install=0
if [[ ! -f "$GLIMPSEUI_DIR/src/glimpse.mjs" ]]; then
  needs_install=1
elif [[ ! -f "$STAMP" ]] || [[ "$ROOT/package.json" -nt "$STAMP" ]]; then
  needs_install=1
fi

if [[ "$needs_install" == "1" ]]; then
  if ! command -v npm >/dev/null 2>&1; then
    echo "glimpse: npm is not on PATH. Install Node.js 22+ (which ships npm) and retry." >&2
    exit 1
  fi
  echo "glimpse: installing glimpseui (first run)..." >&2
  (cd "$ROOT" && npm install --omit=dev --no-audit --no-fund --workspaces=false --no-package-lock) >&2
  touch "$STAMP"
fi

HOST_BIN=""
BUILD_TARGET=""
HOST_DEPS_HINT=""
# glimpse falls back to a system Chromium on Linux when the native helper is
# missing, so a failed Linux build is a warning rather than an error.
BUILD_REQUIRED=1

case "$(uname -s)" in
  Darwin)
    HOST_BIN="$GLIMPSEUI_DIR/src/glimpse"
    BUILD_TARGET="build:macos"
    HOST_DEPS_HINT="macOS requires Xcode Command Line Tools (provides swiftc). Install with: xcode-select --install"
    ;;
  Linux)
    HOST_BIN="$GLIMPSEUI_DIR/src/glimpse"
    BUILD_TARGET="build:linux"
    HOST_DEPS_HINT="Linux requires Rust (https://rustup.rs) and GTK4/WebKitGTK dev packages. See: https://github.com/hazat/glimpse#linux"
    BUILD_REQUIRED=0
    ;;
  MINGW*|MSYS*|CYGWIN*|Windows_NT)
    HOST_BIN="$GLIMPSEUI_DIR/native/windows/bin/glimpse.exe"
    BUILD_TARGET="build:windows"
    HOST_DEPS_HINT="Windows requires the .NET 8 SDK. Install from: https://dotnet.microsoft.com/download/dotnet/8.0"
    ;;
esac

# glimpse skips its bundled helper when the user points it at their own binary.
if [[ -n "$HOST_BIN" && ! -x "$HOST_BIN" && -z "${GLIMPSE_BINARY_PATH:-}${GLIMPSE_HOST_PATH:-}" ]]; then
  if [[ -f "$GLIMPSEUI_DIR/.glimpse-build-skipped" ]]; then
    echo "glimpse: glimpseui's postinstall reported:" >&2
    sed 's/^/  /' "$GLIMPSEUI_DIR/.glimpse-build-skipped" >&2
  fi
  echo "glimpse: building the Glimpse native helper..." >&2

  build_status=0
  (cd "$GLIMPSEUI_DIR" && npm run "$BUILD_TARGET") >&2 || build_status=$?

  if [[ "$build_status" -ne 0 || ! -x "$HOST_BIN" ]]; then
    echo "" >&2
    if [[ "$BUILD_REQUIRED" == "0" ]]; then
      echo "glimpse: native helper build failed; glimpse will use a system Chromium browser instead." >&2
      echo "glimpse: for the native backend: $HOST_DEPS_HINT" >&2
    else
      echo "glimpse: failed to build the Glimpse native helper." >&2
      echo "glimpse: $HOST_DEPS_HINT" >&2
      echo "glimpse: after installing the prerequisites, re-run this script or run:" >&2
      echo "  (cd '$GLIMPSEUI_DIR' && npm run $BUILD_TARGET)" >&2
      exit 1
    fi
  fi
fi

echo "$GLIMPSEUI_DIR"
