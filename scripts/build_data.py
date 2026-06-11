#!/usr/bin/env python3
"""
Build vocabulary data for the Danish Vocabulary Reader extension.
Copies and validates JSON files from the source web app.
"""
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

SRC = Path("/Users/sungeng/Documents/danish-vocabulary/apps/vocab-podcast-web")
DST = Path(__file__).parent.parent / "data"
DST.mkdir(parents=True, exist_ok=True)

REQUIRED_FILES = ["vocab_index.json", "vocab_detail.json"]
OPTIONAL_FILES = {
    "extra_vocab.json": {"version": 1, "items": {}},
    "oov_ignore.json": [],
    "user_mastery.json": {},
}

errors = []
counts = {}

def copy_and_validate(src_path, dst_path, default=None):
    if src_path.exists():
        shutil.copy2(src_path, dst_path)
        try:
            with open(dst_path) as f:
                data = json.load(f)
            print(f"  ✓ {dst_path.name}: {type(data).__name__}", end="")
            if isinstance(data, dict):
                print(f" ({len(data)} keys)")
                return len(data)
            elif isinstance(data, list):
                print(f" ({len(data)} items)")
                return len(data)
            else:
                print()
                return 0
        except json.JSONDecodeError as e:
            errors.append(f"JSON error in {dst_path.name}: {e}")
            return 0
    else:
        if default is not None:
            with open(dst_path, "w") as f:
                json.dump(default, f, ensure_ascii=False, indent=2)
            print(f"  ~ {dst_path.name}: created default ({type(default).__name__})")
            return 0
        else:
            errors.append(f"Required file not found: {src_path}")
            return 0

print(f"\n=== Danish Vocabulary Reader — Data Build ===")
print(f"Source: {SRC}")
print(f"Target: {DST}")
print()

# Required files
print("Required files:")
for fname in REQUIRED_FILES:
    n = copy_and_validate(SRC / fname, DST / fname)
    counts[fname] = n

# Optional files
print("\nOptional files:")
for fname, default in OPTIONAL_FILES.items():
    n = copy_and_validate(SRC / fname, DST / fname, default=default)
    counts[fname] = n

# Write build meta
meta = {
    "source_path": str(SRC),
    "target_path": str(DST),
    "timestamp": datetime.now(timezone.utc).isoformat(),
    "vocab_index_count": counts.get("vocab_index.json", 0),
    "vocab_detail_count": counts.get("vocab_detail.json", 0),
    "extra_vocab_count": counts.get("extra_vocab.json", 0),
    "mastery_count": counts.get("user_mastery.json", 0),
}
meta_path = DST / "build_meta.json"
with open(meta_path, "w") as f:
    json.dump(meta, f, indent=2, ensure_ascii=False)
print(f"\n  ✓ build_meta.json written")

if errors:
    print("\n=== ERRORS ===")
    for e in errors:
        print(f"  ✗ {e}")
    sys.exit(1)
else:
    print("\n=== Build complete ✓ ===\n")
