#!/usr/bin/env bash

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_DIR="$ROOT_DIR/plugin"
PATCH_FILE="$ROOT_DIR/skill-md.patch"
SOURCE_FILE=$1
SKILL_FILE="$PLUGIN_DIR/SKILL.md"

if [ -z "$SOURCE_FILE" ]; then
  echo "Usage: $0 <source-file>" >&2
  exit 1
fi

set -euo pipefail

if [ ! -f "$SOURCE_FILE" ]; then
  echo "Source file $SOURCE_FILE not found." >&2
  exit 1
fi

echo "Creating patch..."
diff -L SKILL.md -L SKILL.md -Nua "$SKILL_FILE" "$SOURCE_FILE" > "$PATCH_FILE"
echo "Patch created at $PATCH_FILE."
