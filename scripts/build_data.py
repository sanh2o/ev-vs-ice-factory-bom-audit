#!/usr/bin/env python3
"""Extract EV vs ICE factory BOM subsystem data directly from ManufacturingAtlas auto.js."""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

STUDY_DIR = Path(__file__).resolve().parents[1]
DEFAULT_AUTO_JS = Path(__file__).resolve().parents[3] / "cf" / "public" / "data" / "auto.js"
AUTO_JS = Path(os.environ.get("AUTO_JS_PATH", str(DEFAULT_AUTO_JS)))

NODE_EXTRACT = r"""
const fs = require('fs');
const vm = require('vm');
const code = fs.readFileSync(process.argv[1], 'utf8');
const ctx = { window: {} };
vm.runInNewContext(code, ctx);
const M = ctx.window.MFG || ctx.MFG;
if (!M || !M.autoSys || !M.autoArch || !M.autoMats) {
  throw new Error('Missing expected MFG auto structures');
}
const out = {
  archetypes: M.autoArch.map((a) => ({
    id: a.id,
    name: a.n,
    short: a.s,
    key: a.k,
    what: a.what,
    example: a.eg,
  })),
  materials: Object.entries(M.autoMats).map(([id, m]) => ({
    id,
    name: m.n,
    top_country: m.top ? m.top[0] : 'Diversified',
    top_share_pct: m.top ? m.top[1] : 0,
    chain: m.chain || null,
    confidence: m.conf || 'C',
  })),
  chokepoints: M.AUTO_CHOKE || [],
  subsystems: M.autoSys.map((s) => ({
    id: s.id,
    name: s.n,
    short: s.sn || s.n,
    cost_usd: s.cost,       // [ice, evb, evi]
    parts: s.parts,         // [ice, evb, evi]
    tier1_suppliers: s.t1,  // [ice, evb, evi]
    own_share: s.own,       // [ice, evb, evi]
    material_share: s.mat,
    materials: s.mats || {},
    materials_by_arch: s.matsBy || null,
    fate: s.fate || 'same',
    confidence: s.conf || 'C',
    how: s.how || '',
    ev_shift: s.ev || '',
  })),
};
process.stdout.write(JSON.stringify(out));
"""


def main() -> int:
    assert AUTO_JS.is_file(), f"auto.js not found at {AUTO_JS}"
    res = subprocess.run(["node", "-e", NODE_EXTRACT, str(AUTO_JS)], capture_output=True, text=True, check=True)
    raw = json.loads(res.stdout)

    # Verify reference totals match expected factory-gate crossover scale
    totals = [sum(s["cost_usd"][i] for s in raw["subsystems"]) for i in range(3)]
    parts = [sum(s["parts"][i] for s in raw["subsystems"]) for i in range(3)]
    # Identify battery subsystem cost to store baseline $/kWh
    batt_sub = next((s for s in raw["subsystems"] if s["id"] in ("batt", "battery")), None)
    assert batt_sub is not None, "Missing battery subsystem in auto.js"
    ref_kwh = 72.0
    ref_pack_usd_kwh = round(batt_sub["cost_usd"][1] / ref_kwh, 1)

    payload = {
        "meta": {
            "source": "ManufacturingAtlas automotive teardown & subsystem BOM dataset (2026 reference crossover)",
            "currency": "USD (factory gate, pre-R&D/warranty/dealer/tax)",
            "ref_pack_kwh": ref_kwh,
            "ref_pack_usd_per_kwh": ref_pack_usd_kwh,
            "battery_subsystem_id": batt_sub["id"],
            "baseline_totals_usd": {"ice": totals[0], "evb": totals[1], "evi": totals[2]},
            "baseline_parts": {"ice": parts[0], "evb": parts[1], "evi": parts[2]},
            "subsystem_count": len(raw["subsystems"]),
        },
        "segments": [
            {"id": "compact", "name": "Compact Hatchback / Sedan", "non_batt_mult": 0.78, "default_kwh": 52, "ice_powertrain_mult": 0.85},
            {"id": "crossover", "name": "Mid-size Crossover (Reference)", "non_batt_mult": 1.00, "default_kwh": 72, "ice_powertrain_mult": 1.00},
            {"id": "pickup_suv", "name": "Large SUV / Pickup", "non_batt_mult": 1.28, "default_kwh": 105, "ice_powertrain_mult": 1.25},
            {"id": "van", "name": "Commercial Delivery Van", "non_batt_mult": 1.12, "default_kwh": 85, "ice_powertrain_mult": 1.10},
        ],
        **raw,
    }

    out_path = STUDY_DIR / "web" / "data" / "auto_bom.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(
        f"Wrote {len(raw['subsystems'])} subsystems, {len(raw['materials'])} materials -> {out_path}\n"
        f"  Totals USD: ICE=${totals[0]:,}, EV bought-in=${totals[1]:,}, EV integrated=${totals[2]:,}\n"
        f"  Parts: ICE={parts[0]:,}, EV bought-in={parts[1]:,}, EV integrated={parts[2]:,}\n"
        f"  Battery sub '{batt_sub['id']}': ${batt_sub['cost_usd'][1]:,} (~${ref_pack_usd_kwh}/kWh @ {ref_kwh} kWh)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
