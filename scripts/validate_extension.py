#!/usr/bin/env python3
"""Validate the extension structure and files."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
errors = []
warnings = []

def check(cond, msg, is_error=True):
    if not cond:
        (errors if is_error else warnings).append(msg)
    return cond

def read_json(path):
    try:
        with open(path) as f:
            return json.load(f)
    except Exception as e:
        errors.append(f"Cannot read {path}: {e}")
        return None

print("\n=== Validate Extension ===")

# Manifest
manifest_path = ROOT / "manifest.json"
check(manifest_path.exists(), "manifest.json must exist")
manifest = read_json(manifest_path)
if manifest:
    check(manifest.get("manifest_version") == 3, "manifest_version must be 3")
    check(manifest.get("name") == "Danish Vocabulary Reader", "name must be 'Danish Vocabulary Reader'")
    check("action" in manifest, "manifest must have 'action'")
    check("background" in manifest, "manifest must have 'background'")
    check("service_worker" in manifest.get("background", {}), "background must have service_worker")
    check("storage" in manifest.get("permissions", []), "must request 'storage' permission")

# Required source files
REQUIRED = [
    "src/background/service_worker.js",
    "src/content/content.js",
    "src/content/content.css",
    "src/popup/popup.html",
    "src/popup/popup.js",
    "src/popup/popup.css",
    "src/options/options.html",
    "src/options/options.js",
    "src/options/options.css",
    "src/lib/vocabEngine.js",
    "src/lib/tokenizer.js",
    "src/lib/morphology.js",
    "src/lib/storage.js",
    "src/lib/googleSheetsSync.js",
    "src/lib/domScanner.js",
    "src/lib/card.js",
    "src/lib/logger.js",
    "data/vocab_index.json",
    "data/vocab_detail.json",
    "data/extra_vocab.json",
    "data/oov_ignore.json",
    "scripts/build_data.py",
]

print("\nChecking required files…")
for rel in REQUIRED:
    path = ROOT / rel
    exists = path.exists()
    print(f"  {'✓' if exists else '✗'} {rel}")
    check(exists, f"Missing required file: {rel}")

# Data files valid JSON
print("\nValidating data JSON…")
for fname in ["vocab_index.json", "vocab_detail.json", "extra_vocab.json", "oov_ignore.json"]:
    path = ROOT / "data" / fname
    if path.exists():
        data = read_json(path)
        ok = data is not None
        print(f"  {'✓' if ok else '✗'} {fname}")

# Check no token-like strings committed to JS/JSON files
print("\nScanning for leaked tokens/secrets…")
TOKEN_PATTERNS = [
    re.compile(r'ghp_[A-Za-z0-9]{36}'),          # GitHub PAT
    re.compile(r'ya29\.[A-Za-z0-9_-]{60,}'),      # Google OAuth token
    re.compile(r'AIza[A-Za-z0-9_-]{35}'),          # Google API key
    re.compile(r'"password"\s*:\s*"[^"]{8,}"'),
]
scan_exts = {".js", ".json", ".html", ".py", ".sh", ".css"}
leaked = False
for path in ROOT.rglob("*"):
    if path.suffix not in scan_exts: continue
    if ".git" in path.parts: continue
    if "node_modules" in path.parts: continue
    try:
        text = path.read_text(errors="replace")
        for pat in TOKEN_PATTERNS:
            if pat.search(text):
                errors.append(f"Possible token in {path.relative_to(ROOT)}")
                leaked = True
    except Exception:
        pass
if not leaked:
    print("  ✓ No obvious tokens found")

# Icon files
print("\nChecking icons…")
for size in [16, 48, 128]:
    p = ROOT / f"icons/icon{size}.png"
    print(f"  {'✓' if p.exists() else '~ (missing, use placeholder)'} icon{size}.png")

# Summary
print(f"\n{'=== VALID ===' if not errors else '=== ERRORS FOUND ==='}")
for w in warnings:
    print(f"  ⚠ {w}")
for e in errors:
    print(f"  ✗ {e}")

if errors:
    sys.exit(1)
else:
    print("  Extension looks good for local unpacked loading.\n")
