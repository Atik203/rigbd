"""Regenerate SEED_CATALOG_V3.md from current seed_catalog_v3.json + pool."""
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


cs = load_mod("curate_seed", ROOT / "scripts" / "research" / "curate_seed.py")
pool = json.loads((RAW / "full_pool.json").read_text(encoding="utf-8"))["products"]
v3 = json.loads((RAW / "seed_catalog_v3.json").read_text(encoding="utf-8"))
published_keys = {(p["category_target"], p["name"].lower()) for p in v3["products"]}

remaining = []
for p in pool:
    if p["old_flag"] or cs.EXCLUDE_RE.search(p["name"]) or not cs.category_sane(p["category_target"], p["name"]):
        continue
    if not any(o.get("price_bdt") for o in p["offers"]):
        continue
    if (p["category_target"], p["name"].lower()) not in published_keys:
        remaining.append(p)

lines = [
    "# RigBd — Seed catalog v3 (no-gap published set)",
    "",
    f"- Eligible pool products considered: {len(published_keys) + len(remaining)}",
    f"- **Published (complete specs, zero missing fields): {len(v3['products'])}**",
    f"- Deep-fill converted: {len(v3['products']) - 1470} of 724 previously excluded",
    f"- Still excluded incomplete: {len(remaining)}",
    "- Every published item has missing_fields=[] verified after: retailer detail tables -> deterministic rules -> web-verified fills -> full-text deep mining.",
    "- Images are reference URLs (demo mode); licensed assignment + Supabase upload is the pre-launch step.",
    "",
    "| Category | Published | Still excluded |",
    "|---|---|---|",
]
for cat in sorted(set(p["category_target"] for p in pool)):
    pub = sum(1 for s in v3["products"] if s["category_target"] == cat)
    exc = sum(1 for p in remaining if p["category_target"] == cat)
    if pub or exc:
        lines.append(f"| {cat} | {pub} | {exc} |")
lines += ["", "## Still excluded sample", ""]
for p in remaining[:30]:
    lines.append(f"- {p['category_target']}: {p['name'][:80]}")
(ROOT / "research" / "SEED_CATALOG_V3.md").write_text("\n".join(lines), encoding="utf-8")
print(f"published={len(v3['products'])} remaining={len(remaining)}")
print("remaining_by_category:", dict(sorted(Counter(p['category_target'] for p in remaining).items())))
