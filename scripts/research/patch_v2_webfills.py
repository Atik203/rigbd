"""Apply fill_web FILLS (web-verified values) to seed_catalog_v2.json."""
import importlib.util
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "research" / "raw"


def load_mod(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


fw = load_mod("fill_web", ROOT / "scripts" / "research" / "fill_web.py")  # re-applies to v1 harmlessly (idempotent)
v2 = load_mod("curate_v2", ROOT / "scripts" / "research" / "curate_seed_v2.py")

data = json.loads((RAW / "seed_catalog_v2.json").read_text(encoding="utf-8"))
applied = 0
for item in data["products"]:
    for needle, fills, source in fw.FILLS:
        if needle.lower() in item["name"].lower():
            for k, v in fills.items():
                if k not in item["rigcheck_specs"]:
                    item["rigcheck_specs"][k] = v
                    applied += 1
            item["web_fill_source"] = source
            break
    missing = [f for f in fw.REQUIRED.get(item["category_target"], []) if f not in item["rigcheck_specs"]]
    if item["category_target"] == "cooler":
        need = "radiator_mm" if item["rigcheck_specs"].get("kind") == "aio" else "height_mm"
        if need not in item["rigcheck_specs"]:
            missing.append(need)
    item["missing_fields"] = missing
    item["builder_eligible"] = bool(item["category_target"] in v2.COMPONENTS and not missing)

data["builder_eligible_count"] = sum(1 for s in data["products"] if s["builder_eligible"])
(RAW / "seed_catalog_v2.json").write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

lines = [
    "# RigBd — Seed catalog v2 summary (REVIEW ONLY)",
    "",
    f"- Published-catalog picks: {len(data['products'])} · Builder-eligible (complete RigCheck specs): {data['builder_eligible_count']}",
    "- v1 featured 124 force-included. Detail specs fetched for builder-core subset; remaining component SKUs mapped by model rules only (missing flagged). Web-verified fills applied (per-item web_fill_source).",
    "- Images are reference URLs (demo hotlink mode); licensed assignment + Supabase upload is a pre-launch task.",
    "",
    "| Category | Count | Builder-eligible | Top missing fields |",
    "|---|---|---|---|",
]
for cat in v2.TARGETS:
    items = [s for s in data["products"] if s["category_target"] == cat]
    elig = sum(1 for s in items if s["builder_eligible"])
    miss = Counter(f for s in items for f in s["missing_fields"])
    lines.append(f"| {cat} | {len(items)} | {elig} | {dict(miss.most_common(3))} |")
lines += ["", "## Next steps", "", "1. Team reviews seed_catalog_v2.json: rewrite descriptions (featured first), complete builder-core specs, assign licensed images.", "2. Phase 0 scaffold + seed script imports this file (seller_slot maps to 4 demo shops)."]
(ROOT / "research" / "SEED_CATALOG_V2.md").write_text("\n".join(lines), encoding="utf-8")
print(f"web fills applied={applied} builder_eligible={data['builder_eligible_count']}")
print("remaining_missing:", dict(Counter(f for p in data['products'] for f in p['missing_fields'])))
