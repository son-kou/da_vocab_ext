#!/usr/bin/env python3
"""
Export CSV templates for the five Google Sheets tabs.
Import these into a new Google Sheet to set up the correct column structure.
"""
import csv
from pathlib import Path

ROOT = Path(__file__).parent.parent
OUT = ROOT / "exports" / "sheet_templates"
OUT.mkdir(parents=True, exist_ok=True)

TEMPLATES = {
    "selected_vocab.csv": [
        ["lemma","surfaces_json","zh","en","pos","rank","source","selected","count","mastery_level","first_seen","updated_at"],
        ["kommune","[\"kommunens\",\"kommunen\"]","市，城市","municipality","noun","500","main","TRUE","3","","2024-01-01T00:00:00Z","2024-01-01T00:00:00Z"],
    ],
    "oov_vocab.csv": [
        ["lemma","surfaces_json","zh","en","source_json","status","selected","count","first_seen","updated_at"],
        ["lunte","[\"lunte\"]","待补充","","{}","pending","TRUE","1","2024-01-01T00:00:00Z","2024-01-01T00:00:00Z"],
    ],
    "web_actions.csv": [
        ["action_id","lemma","surface","action","source","page_domain","timestamp"],
        ["uuid-here","kommune","kommunens","mark_need_study","main","dr.dk","2024-01-01T00:00:00Z"],
    ],
    "mastery_snapshot.csv": [
        ["lemma","level","interval","reps","lapses","ease","deck","updated_at"],
        ["kommune","known","21","10","1","2.5","Basic Danish 8000","2024-01-01T00:00:00Z"],
    ],
    "sync_meta.csv": [
        ["key","value","updated_at"],
        ["last_sync","2024-01-01T00:00:00Z","2024-01-01T00:00:00Z"],
        ["ext_version","0.1.0","2024-01-01T00:00:00Z"],
    ],
}

for fname, rows in TEMPLATES.items():
    path = OUT / fname
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerows(rows)
    print(f"  ✓ {path.relative_to(ROOT)}")

print(f"\n✓ CSV templates written to exports/sheet_templates/")
print("  Import each CSV as a new sheet tab in your Google Spreadsheet.")
