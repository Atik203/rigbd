import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
data = json.loads((ROOT / "research" / "raw" / "seed_catalog.json").read_text(encoding="utf-8"))
KEYS = ("dimension", "length", "power", "tdp", "socket", "psu", "watt", "size", "height", "fan", "support")
for p in data["products"]:
    if not p["missing_fields"]:
        continue
    rel = {k: v for k, v in (p.get("specs_raw") or {}).items() if any(s in k.lower() for s in KEYS)}
    print(f"{p['category_target']} | {p['name'][:80]} | missing={p['missing_fields']} | specs_src={p.get('specs_source_url')} | rel={rel}")
