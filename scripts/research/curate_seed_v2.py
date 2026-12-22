"""Curate seed catalog v2 (~1000 SKUs) from full_pool.json.

- ~1006 published SKUs across all departments (filters/brands get real data)
- v1 featured 124 force-included first, then recency-ranked fills per category
- Detail specs fetched for a 200-SKU builder-core subset (plus v1 reuse);
  other components get model-rule mapping only and builder_eligible=false
  until their specs are completed (flagged in missing_fields, never invented)
- Images remain reference URLs (hotlink demo mode); licensed assignment is
  a pre-launch team task (see blueprint IMAGE_MODE decision)
Outputs: research/raw/seed_catalog_v2.json + research/SEED_CATALOG_V2.md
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

def load_mod(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

cs = load_mod("curate_seed", ROOT / "scripts" / "research" / "curate_seed.py")
imp = load_mod("improve_specs", ROOT / "scripts" / "research" / "improve_specs.py")

TARGETS = {
    "processor": 60, "motherboard": 60, "ram": 55, "graphics-card": 60,
    "storage": 55, "psu": 50, "case": 60, "cooler": 60,
    "laptop": 70, "monitor": 90, "keyboard": 80, "mouse": 80, "headset": 60,
    "speaker": 35, "earbuds": 35, "gamepad": 35, "microphone": 20, "mousepad": 20,
    "smartwatch": 10, "iem": 11,
}
COMPONENTS = {"processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"}
DETAIL_CAP = 200


def recency(offer):
    m = re.search(r"/(20\d{2})/(\d{2})/", offer.get("image_url") or "")
    return int(m.group(1)) * 12 + int(m.group(2)) if m else 0


def best_offer(p):
    priced = [o for o in p["offers"] if o.get("price_bdt")]
    if not priced:
        return None
    with_img = [o for o in priced if o.get("image_url")]
    pool = with_img or priced
    return min(pool, key=lambda o: o["price_bdt"])


def main():
    pool = json.loads((RAW / "full_pool.json").read_text(encoding="utf-8"))["products"]
    v1 = json.loads((RAW / "seed_catalog.json").read_text(encoding="utf-8"))["products"]
    v1_by_key = {(i["category_target"], i["name"].lower()): i for i in v1}

    by_cat = {}
    for p in pool:
        by_cat.setdefault(p["category_target"], []).append(p)

    selected = []  # (product, best_offer, is_v1)
    for cat, quota in TARGETS.items():
        elig = []
        for p in by_cat.get(cat, []):
            if p["old_flag"] or cs.EXCLUDE_RE.search(p["name"]) or not cs.category_sane(cat, p["name"]):
                continue
            bo = best_offer(p)
            if bo:
                elig.append((p, bo))
        forced = [(p, bo) for p, bo in elig if (cat, p["name"].lower()) in v1_by_key]
        rest = [(p, bo) for p, bo in elig if (cat, p["name"].lower()) not in v1_by_key]
        rest.sort(key=lambda x: (-max(recency(o) for o in x[0]["offers"]), -len(x[0]["offers"]), x[1]["price_bdt"]))
        picks = list(forced)
        brand_count = Counter(p["brand_guess"] for p, _ in picks)
        cap = max(3, quota // 3)
        for p, bo in rest:
            if len(picks) >= quota:
                break
            if brand_count[p["brand_guess"]] >= cap:
                continue
            picks.append((p, bo))
            brand_count[p["brand_guess"]] += 1
        if len(picks) < quota:
            for p, bo in rest:
                if len(picks) >= quota:
                    break
                if (p, bo) not in picks:
                    picks.append((p, bo))
        print(f"{cat}: selected {len(picks)}/{quota} (forced v1={len(forced)})", flush=True)
        for p, bo in picks:
            selected.append((p, bo, (cat, p["name"].lower()) in v1_by_key))

    # detail-fetch candidates: new component picks, recency-ranked, capped
    fetch_candidates = [(p, bo) for p, bo, is_v1 in selected
                        if p["category_target"] in COMPONENTS and not is_v1]
    fetch_candidates.sort(key=lambda x: -max(recency(o) for o in x[0]["offers"]))
    fetch_set = {id(p) for p, _ in fetch_candidates[:DETAIL_CAP]}
    print(f"detail-fetching {len(fetch_set)} new component SKUs (cap {DETAIL_CAP})", flush=True)

    site_rank = {"startech": 0, "ryans": 1, "techland": 2, "ezgadgets": 3, "techdiversity": 4, "vibe": 5, "gadgetnova": 6}
    seed, seller_counter = [], Counter()
    for p, bo, is_v1 in selected:
        cat = p["category_target"]
        v1_item = v1_by_key.get((cat, p["name"].lower()))
        if v1_item and is_v1:
            specs = v1_item.get("specs_raw") or {}
            specs_source = v1_item.get("specs_source_url") or bo["url"]
        elif id(p) in fetch_set:
            time.sleep(DELAY)
            specs, err = cs.fetch_specs(bo["url"])
            specs_source = bo["url"]
            if not specs:
                for alt in sorted(p["offers"], key=lambda o: site_rank.get(o["site"], 9)):
                    if alt["url"] == bo["url"]:
                        continue
                    time.sleep(DELAY)
                    alt_specs, _ = cs.fetch_specs(alt["url"])
                    if alt_specs:
                        specs, specs_source = alt_specs, alt["url"]
                        break
        else:
            specs, specs_source = {}, bo["url"]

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
            "featured_v1": bool(is_v1),
            "seller_slot": seller_counter[cat] % 4,
        }
        seller_counter[cat] += 1
        item["rigcheck_specs"] = cs.map_specs(cat, p["name"], specs)
        imp.improve(item)
        item["builder_eligible"] = bool(cat in COMPONENTS and not item["missing_fields"])
        seed.append(item)

    out = {
        "generated_at": "2026-12-22",
        "note": "Seed catalog v2 (~1000 SKUs). Builder-eligible SKUs have complete RigCheck specs; others are catalog-only until specs completed. Images: reference hotlink for demo, licensed required pre-launch.",
        "count": len(seed),
        "builder_eligible_count": sum(1 for s in seed if s["builder_eligible"]),
        "products": seed,
    }
    (RAW / "seed_catalog_v2.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        "# RigBd — Seed catalog v2 summary (REVIEW ONLY)",
        "",
        f"- Published-catalog picks: {len(seed)} · Builder-eligible (complete RigCheck specs): {out['builder_eligible_count']}",
        "- v1 featured 124 force-included. Detail specs fetched for builder-core subset; remaining component SKUs mapped by model rules only (missing flagged).",
        "- Images are reference URLs (demo hotlink mode); licensed assignment + Supabase upload is a pre-launch task.",
        "",
        "| Category | Count | Builder-eligible | Top missing fields |",
        "|---|---|---|---|",
    ]
    for cat in TARGETS:
        items = [s for s in seed if s["category_target"] == cat]
        elig = sum(1 for s in items if s["builder_eligible"])
        miss = Counter(f for s in items for f in s["missing_fields"])
        lines.append(f"| {cat} | {len(items)} | {elig} | {dict(miss.most_common(3))} |")
    lines += ["", "## Next steps", "", "1. Team reviews seed_catalog_v2.json: rewrite descriptions (featured first), complete builder-core specs, assign licensed images.", "2. Phase 0 scaffold + seed script imports this file (seller_slot maps to 4 demo shops)."]
    (ROOT / "research" / "SEED_CATALOG_V2.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"DONE v2={len(seed)} builder_eligible={out['builder_eligible_count']}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
