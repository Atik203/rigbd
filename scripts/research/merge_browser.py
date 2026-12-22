"""Merge browser-collected site JSONs (research/raw/browser/*.json) into full_pool."""
import csv
import importlib.util
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "research" / "raw"
spec = importlib.util.spec_from_file_location("collect_full", ROOT / "scripts" / "research" / "collect_full.py")
cf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cf)

data = json.loads((RAW / "full_pool.json").read_text(encoding="utf-8"))
by_key = {p["key"]: p for p in data["products"]}
added = 0
for bf in sorted((RAW / "browser").glob("*.json")):
    payload = json.loads(bf.read_text(encoding="utf-8"))
    site = payload.get("site", bf.stem)
    for it in payload.get("products", []):
        name = (it.get("name") or "").strip()
        if len(name) < 8 or not it.get("url"):
            continue
        cat = it.get("category_target") or "misc"
        k = cf.norm_key(name, cat)
        rec = by_key.get(k)
        if rec is None:
            rec = {"key": k, "name": name, "category_target": cat,
                   "brand_guess": cf.brand_guess(name), "old_flag": bool(cf.OLD_RE.search(name)), "offers": []}
            by_key[k] = rec
        offer = {"site": site, "url": it["url"], "price_bdt": it.get("price_bdt"),
                 "price_max_bdt": it.get("price_max_bdt"), "price_old_bdt": it.get("price_old_bdt"),
                 "image_url": it.get("image_url")}
        if not any(o.get("url") == offer["url"] and o.get("site") == site for o in rec["offers"]):
            rec["offers"].append(offer)
            added += 1

products = sorted(by_key.values(), key=lambda r: (r["category_target"], r["name"].lower()))
total_offers = sum(len(p["offers"]) for p in products)
old_count = sum(1 for p in products if p["old_flag"])
by_site = Counter(o["site"] for p in products for o in p["offers"])
data["products"] = products
data["count_offers_total"] = total_offers
data["count_deduped_products"] = len(products)
data["count_old_flagged"] = old_count
data["counts_by_site_offers"] = dict(by_site)
(RAW / "full_pool.json").write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

with open(RAW / "full_pool.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(["dedup_key", "name", "category", "brand_guess", "old_flag", "site", "price_bdt", "url", "image_url"])
    for p in products:
        for o in p["offers"]:
            w.writerow([p["key"], p["name"], p["category_target"], p["brand_guess"], p["old_flag"], o["site"], o.get("price_bdt"), o["url"], o.get("image_url") or ""])

lines = [
    "# RigBd — Full research pool (REVIEW ONLY, private)",
    "",
    f"- Offers by site: {dict(by_site)}",
    f"- Total offers: {total_offers} · Deduped products: {len(products)} · Old/rebox flagged: {old_count}",
    "- Dedup key: normalized name + category (offers from every site kept per product). Cross-site near-duplicates with different title wording remain separate until curation.",
    "- Sites: StarTech, Ryans, Techland, Gadget Nova (requests) + EZ Gadgets, Tech Diversity, Vibe Gaming (browser DOM).",
    "",
]
for cat in sorted(set(p["category_target"] for p in products)):
    in_cat = [p for p in products if p["category_target"] == cat]
    lines += [f"## {cat} ({len(in_cat)} deduped, {sum(len(p['offers']) for p in in_cat)} offers)", ""]
    priced = [p for p in in_cat if any(o.get("price_bdt") for o in p["offers"])]
    priced.sort(key=lambda p: max((o.get("price_bdt") or 0) for o in p["offers"]), reverse=True)
    lines.append("Highest-priced (current/latest sample):")
    for p in priced[:3]:
        best = max(p["offers"], key=lambda o: o.get("price_bdt") or 0)
        lines.append(f"- {p['name']} — ৳{best.get('price_bdt')} via {best['site']} ({len(p['offers'])} offer(s))")
    lines.append("")
(ROOT / "research" / "FULL_REVIEW.md").write_text("\n".join(lines), encoding="utf-8")
print(f"browser offers added={added} total_offers={total_offers} deduped={len(products)} old={old_count} by_site={dict(by_site)}")
