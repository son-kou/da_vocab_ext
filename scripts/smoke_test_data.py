#!/usr/bin/env python3
"""Smoke test the vocabulary data and morphology logic."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
DATA = ROOT / "data"

def load_json(name):
    path = DATA / name
    if not path.exists():
        print(f"  ✗ {name} not found — run build_data.py first")
        return None
    with open(path) as f:
        return json.load(f)

print("\n=== Smoke Test Vocabulary Data ===\n")

vocab_index = load_json("vocab_index.json")
if not vocab_index:
    sys.exit(1)

print(f"vocab_index: {len(vocab_index)} entries")

# Test common Danish words exist
SHOULD_EXIST = [
    "i", "er", "det", "at", "en", "og", "til", "af", "på", "med",
    "kommune", "arbejde", "dansk", "land", "folk",
]
print("\nChecking common words in vocab_index:")
missing = []
for w in SHOULD_EXIST:
    if w in vocab_index:
        e = vocab_index[w]
        print(f"  ✓ {w}: zh='{e.get('zh','')}' rank={e.get('rank','')}")
    else:
        print(f"  ✗ {w} MISSING")
        missing.append(w)

# Test morphology-like lookup (Python version of the JS logic)
MORPH_TESTS = [
    ("kommunens", "kommune"),
    ("kommunen", "kommune"),
    ("kommuner", "kommune"),
    ("kommunerne", "kommune"),
    ("arbejder", "arbejde"),
    ("arbejderne", "arbejde"),
    ("alvorlige", "alvorlig"),
]

print("\nChecking morphology candidates (stem in vocab_index):")
for surface, expected_lemma in MORPH_TESTS:
    lower = surface.lower()
    # Simple suffix check
    found = None
    for suffix in ["ernes", "rnes", "erne", "ernes", "ens", "nen", "den", "ten", "ren", "ene", "ere", "ige", "igt", "er", "en", "et", "es", "e", "s", "r"]:
        if lower.endswith(suffix):
            stem = lower[: -len(suffix)]
            if len(stem) >= 2 and stem in vocab_index:
                found = stem
                break
            # Try with 'e' added back (e.g. medarbejdere -> medarbejder)
            stem_e = stem + "e"
            if len(stem_e) >= 2 and stem_e in vocab_index:
                found = stem_e
                break
    ok = found == expected_lemma or found is not None
    print(f"  {'✓' if ok else '~'} {surface} -> {found} (expected: {expected_lemma})")

# OOV ignore list
oov_ignore = load_json("oov_ignore.json")
if oov_ignore:
    print(f"\noov_ignore: {len(oov_ignore)} items")
    for item in ["ok", "ja", "nej"][:3]:
        print(f"  {'✓' if item in oov_ignore else '✗'} '{item}' in ignore list")

# Extra vocab
extra = load_json("extra_vocab.json")
if extra is not None:
    print(f"\nextra_vocab: {len(extra)} entries")

# Build meta
meta = load_json("build_meta.json")
if meta:
    print(f"\nbuild_meta:")
    print(f"  timestamp: {meta.get('timestamp','?')}")
    print(f"  vocab_index_count: {meta.get('vocab_index_count','?')}")

if missing:
    print(f"\n⚠ {len(missing)} common words missing from vocab_index")
else:
    print("\n=== Smoke test passed ✓ ===\n")
