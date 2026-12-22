import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
data = json.loads((ROOT / "research" / "raw" / "full_pool.json").read_text(encoding="utf-8"))
products = data["products"]
offers = [o for p in products for o in p["offers"]]
print(f"deduped={len(products)} offers={len(offers)} old_flagged={data['count_old_flagged']}")
print("offers_by_site:", Counter(o["site"] for o in offers))
print("null_price_by_site:", Counter(o["site"] for o in offers if not o.get("price_bdt")))
print("products_by_category:", dict(sorted(Counter(p["category_target"] for p in products).items())))
print("old_flagged_names:", [p["name"] for p in products if p["old_flag"]][:10])
print("\nTop-price sample per category:")
for cat in sorted(set(p["category_target"] for p in products)):
    in_cat = [p for p in products if p["category_target"] == cat]
    priced = [p for p in in_cat if any(o.get("price_bdt") for o in p["offers"])]
    if priced:
        best_p = max(priced, key=lambda p: max((o.get("price_bdt") or 0) for o in p["offers"]))
        best_o = max(best_p["offers"], key=lambda o: o.get("price_bdt") or 0)
        print(f"- {cat}: {best_p['name'][:90]} — ৳{best_o.get('price_bdt')} ({best_o['site']})")
