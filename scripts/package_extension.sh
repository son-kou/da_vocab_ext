#!/usr/bin/env bash
# Package the extension as a zip for Chrome Web Store submission or sharing
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION=$(python3 -c "import json; print(json.load(open('$ROOT/manifest.json'))['version'])")
DATE=$(date +%Y%m%d)
OUTDIR="$ROOT/exports/chrome_extension"
ZIPFILE="$OUTDIR/da_vocab_ext_v${VERSION}_${DATE}.zip"

mkdir -p "$OUTDIR"

# Validate first
python3 "$ROOT/scripts/validate_extension.py"

# Ensure data is built
if [ ! -f "$ROOT/data/vocab_index.json" ]; then
  echo "Data not built. Running build_data.py first..."
  python3 "$ROOT/scripts/build_data.py"
fi

# Generate icons if missing
if [ ! -f "$ROOT/icons/icon16.png" ]; then
  python3 "$ROOT/scripts/generate_icons.py" 2>/dev/null || echo "Note: icons missing, add them manually"
fi

echo ""
echo "Packaging extension v${VERSION} -> ${ZIPFILE}"

cd "$ROOT"

zip -r "$ZIPFILE" . \
  --exclude "*.git*" \
  --exclude "*.DS_Store" \
  --exclude "exports/*" \
  --exclude "*.zip" \
  --exclude "node_modules/*" \
  --exclude "scripts/*" \
  --exclude "__pycache__/*" \
  --exclude "*.pyc" \
  --exclude ".gitignore" \
  --exclude "*.md" \
  --exclude "user_data/*"

echo "✓ Package created: $ZIPFILE"
echo ""
echo "To load as unpacked extension:"
echo "  1. Open chrome://extensions"
echo "  2. Enable Developer mode"
echo "  3. Click 'Load unpacked'"
echo "  4. Select: $ROOT"
