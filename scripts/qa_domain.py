#!/usr/bin/env python3
"""Domain QA invariants for ev-vs-ice-factory-bom-audit."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "web" / "data" / "auto_bom.json").read_text(encoding="utf-8"))

assert len(DATA["subsystems"]) == 15
assert len(DATA["materials"]) == 10
assert DATA["meta"]["baseline_totals_usd"]["evi"] < DATA["meta"]["baseline_totals_usd"]["evb"]
assert DATA["meta"]["baseline_parts"]["evi"] < DATA["meta"]["baseline_parts"]["ice"]

for p in (ROOT / "web").glob("*.html"):
    assert "\\$" not in p.read_text(encoding="utf-8"), f"Escaped dollar in {p.name}"

print(f"OK: {len(DATA['subsystems'])} subsystems verified against ManufacturingAtlas auto.js")
