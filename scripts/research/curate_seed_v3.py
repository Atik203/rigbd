"""Curate seed catalog v3: as close to 2000 published SKUs as verifiably possible.

Selects ALL eligible deduped pool products (filters: old/rebox/discontinued/
used/OEM-tray excluded, category sanity guards, priced offer required).
Detail-fetches spec tables for every component/laptop/monitor pick not
already covered by v2 (with up to 2 alternate-offer fallbacks, StarTech
first), maps RigCheck fields, applies deterministic rules + web fills.
Publishes ONLY products with zero missing required fields (`no gap`):
incomplete SKUs are excluded and listed in SEED_CATALOG_V3.md.
Outputs: research/raw/seed_catalog_v3.json + research/SEED_CATALOG_V3.md
"""
import importlib.util
import json
import re
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "research" / "raw"
DELAY = 1.5
COMPONENTS = {"processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"}
DETAIL_CATS = COMPONENTS | {"laptop", "monitor"}


def load_mod(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


cs = load_mod("curate_seed", ROOT / "scripts" / "research" / "curate_seed.py")
imp = load_mod("improve_specs", ROOT / "scripts" / "research" / "improve_specs.py")
fw = load_mod("fill_web", ROOT / "scripts" / "research" / "fill_web.py")  # idempotent on v1
SITE_RANK = {"startech": 0, "ryans": 1, "techland": 2, "ezgadgets": 3, "techdiversity": 4, "vibe": 5, "gadgetnova": 6}


def best_offer(p):
    priced = [o for o in p["offers"] if o.get("price_bdt")]
    if not priced:
        return None
    with_img = [o for o in priced if o.get("image_url")]
    return min(with_img or priced, key=lambda o: o["price_bdt"])


def recompute_missing(item):
    missing = [f for f in fw.REQUIRED.get(item["category_target"], []) if f not in item["rigcheck_specs"]]
    if item["category_target"] == "cooler":
        need = "radiator_mm" if item["rigcheck_specs"].get("kind") == "aio" else "height_mm"
        if need not in item["rigcheck_specs"]:
            missing.append(need)
    item["missing_fields"] = missing
    return missing


def main():
    pool = json.loads((RAW / "full_pool.json").read_text(encoding="utf-8"))["products"]
    v2_items = {}
    v2_path = RAW / "seed_catalog_v2.json"
    if v2_path.exists():
        for i in json.loads(v2_path.read_text(encoding="utf-8"))["products"]:
            v2_items[(i["category_target"], i["name"].lower())] = i

    eligible = []
    for p in pool:
        if p["old_flag"] or cs.EXCLUDE_RE.search(p["name"]) or not cs.category_sane(p["category_target"], p["name"]):
            continue
        bo = best_offer(p)
        if bo:
            eligible.append((p, bo))
    print(f"eligible pool products: {len(eligible)}", flush=True)

    published, excluded = [], []
    fetch_count = 0
    for idx, (p, bo) in enumerate(eligible):
        cat = p["category_target"]
        key = (cat, p["name"].lower())
        prev = v2_items.get(key)
        specs, specs_source = {}, bo["url"]
        rigcheck = {}
        if prev and (prev.get("specs_raw") or prev.get("rigcheck_specs")):
            specs = prev.get("specs_raw") or {}
            rigcheck = dict(prev.get("rigcheck_specs") or {})
            specs_source = prev.get("specs_source_url") or bo["url"]
        elif cat in DETAIL_CATS:
            time.sleep(DELAY)
            specs, _err = cs.fetch_specs(bo["url"])
            fetch_count += 1
            if not specs:
                for alt in sorted(p["offers"], key=lambda o: SITE_RANK.get(o["site"], 9))[:3]:
                    if alt["url"] == bo["url"]:
                        continue
                    time.sleep(DELAY)
                    alt_specs, _ = cs.fetch_specs(alt["url"])
                    fetch_count += 1
                    if alt_specs:
                        specs, specs_source = alt_specs, alt["url"]
                        break
            if specs:
                rigcheck = cs.map_specs(cat, p["name"], specs)
        if idx % 100 == 0:
            print(f"..{idx}/{len(eligible)} fetches={fetch_count} published_so_far={len(published)}", flush=True)

        item = {
            "category_target": cat,
            "name": p["name"],
            "brand_guess": p["brand_guess"],
            "price_bdt": bo["price_bdt"],
            "source_site": bo["site"],
            "source_url": bo["url"],
            "offers_count": len(p["offers"]),
            "image_reference_url": bo.get("image_url"),
            "image_status": "needs_licensed_image",
            "image_keywords": f"{cat} {p['brand_guess']}".strip(),
            "description_draft": cs.draft_description(p["name"], specs),
            "specs_raw": specs,
            "specs_source_url": specs_source,
            "featured_v1": bool(prev and prev.get("featured_v1")),
            "rigcheck_specs": rigcheck,
        }
        imp.improve(item)
        for needle, fills, source in fw.FILLS:
            if needle.lower() in item["name"].lower():
                for k, v in fills.items():
                    if k not in item["rigcheck_specs"]:
                        item["rigcheck_specs"][k] = v
                item["web_fill_source"] = source
                break
        recompute_missing(item)
        if item["missing_fields"]:
            excluded.append({"category_target": cat, "name": p["name"], "missing_fields": item["missing_fields"]})
        else:
            published.append(item)

    counters = Counter()
    for item in published:
        item["seller_slot"] = counters[item["category_target"]] % 4
        counters[item["category_target"]] += 1
        item["builder_eligible"] = item["category_target"] in COMPONENTS

    out = {
        "generated_at": "2026-12-22",
        "note": "Seed catalog v3: only SKUs with zero missing required fields are published (no-gap guarantee). Images are reference URLs (demo hotlink mode); licensed assignment required pre-launch.",
        "count": len(published),
        "builder_eligible_count": sum(1 for s in published if s["builder_eligible"]),
        "products": published,
    }
    (RAW / "seed_catalog_v3.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")

    miss_counter = Counter(f for e in excluded for f in e["missing_fields"])
    lines = [
        "# RigBd — Seed catalog v3 (no-gap published set)",
        "",
        f"- Eligible pool products considered: {len(eligible)}",
        f"- **Published (complete specs, zero missing fields): {len(published)}**",
        f"- Excluded as incomplete: {len(excluded)} (top missing: {dict(miss_counter.most_common(8))})",
        "- Every published item has missing_fields=[] verified after: retailer detail tables -> deterministic rules -> web-verified fills.",
        "- Images are reference URLs (demo mode); licensed assignment + Supabase upload is the pre-launch step.",
        "",
        "| Category | Published | Excluded incomplete |",
        "|---|---|---|",
    ]
    for cat in sorted(set(p["category_target"] for p in pool)):
        pub = sum(1 for s in published if s["category_target"] == cat)
        exc = sum(1 for e in excluded if e["category_target"] == cat)
        lines.append(f"| {cat} | {pub} | {exc} |")
    lines += ["", "## Excluded (incomplete) sample", ""]
    for e in excluded[:30]:
        lines.append(f"- {e['category_target']}: {e['name'][:80]} — missing {e['missing_fields']}")
    (ROOT / "research" / "SEED_CATALOG_V3.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"DONE published={len(published)} excluded={len(excluded)} fetches={fetch_count}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
