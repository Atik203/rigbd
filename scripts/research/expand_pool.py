"""Expand the research pool toward ~2000 offers (listing-level, polite).

StarTech: default page3/page4 + price-DESC page2 + price-ASC page1 per category.
Ryans: page2 per discovered category (+ RAM/Storage discovery).
GadgetNova: pages 3-4 per category.
Merges new offers into research/raw/full_pool.json (dedup by site+url),
rewrites full_pool.csv + FULL_REVIEW.md. Reuses collect_full adapters.
"""
import csv
import importlib.util
import json
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "research" / "raw"
spec = importlib.util.spec_from_file_location("collect_full", ROOT / "scripts" / "research" / "collect_full.py")
cf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cf)

DELAY = cf.DELAY


def startech_expand():
    base = "https://www.startech.com.bd"
    home = cf.fetch(base + "/")
    hrefs = cf.all_hrefs(home, base)
    targets = [
        ("processor", ["/component/processor"]), ("motherboard", ["/component/motherboard"]),
        ("ram", ["/component/ram"]), ("graphics-card", ["/component/graphics-card"]),
        ("storage", ["solid-state-drive", "hard-disk-drive", "/storage"]),
        ("psu", ["power-supply"]), ("case", ["casing", "computer-case"]),
        ("cooler", ["cpu-cooler", "/cooler"]), ("monitor", ["/monitor"]),
        ("laptop", ["laptop"]), ("keyboard", ["keyboard"]), ("mouse", ["mouse"]),
        ("headset", ["headset", "headphone"]),
    ]
    out, seen = [], set()
    for label, prefs in targets:
        listing = cf.pick(hrefs, prefs)
        if not listing:
            print(f"[startechX:{label}] no listing", flush=True)
            continue
        clean = listing.rstrip("/")
        pages = [clean + "?page=3", clean + "?page=4", clean + "?sort=p.price-DESC&page=2", clean + "?sort=p.price-ASC"]
        for u in pages:
            time.sleep(DELAY)
            try:
                items = cf.startech_cards(cf.fetch(u), base, label)
            except Exception as e:  # noqa: BLE001
                print(f"[startechX:{label}] fetch failed {u}: {e}", flush=True)
                continue
            added = 0
            for it in items:
                if it["url"] not in seen:
                    seen.add(it["url"])
                    out.append(it)
                    added += 1
            print(f"[startechX:{label}] {u} -> {len(items)} cards (+{added} new)", flush=True)
    return out


def ryans_expand():
    base = "https://www.ryans.com"
    home = cf.fetch(base + "/")
    hrefs = [u for u in cf.all_hrefs(home, base) if "?" not in u]
    brand_avoid = ("-asus", "-hp-", "-lenovo", "-dell", "-acer", "-msi-", "-gigabyte", "-apple")
    targets = [
        ("processor", ["desktop-component-processor"]),
        ("motherboard", ["desktop-component-motherboard"]),
        ("ram", ["desktop-component-ram", "desktop-component-memory", "/category/ram", "ram-all-ram"]),
        ("graphics-card", ["desktop-component-graphics-card"]),
        ("storage", ["desktop-component-storage", "solid-state-drive", "hard-disk-drive"]),
        ("psu", ["desktop-component-power-supply"]),
        ("case", ["desktop-component-casing"]),
        ("cooler", ["desktop-component-cpu-cooler"]),
        ("monitor", ["/category/monitor-all-monitor"]),
        ("laptop", ["laptop-all-laptop"]),
        ("keyboard", ["desktop-component-keyboard"]),
        ("mouse", ["desktop-component-mouse"]),
        ("headset", ["sound-system-gaming-headphone"]),
    ]
    out = []
    for label, prefs in targets:
        listing = cf.pick(hrefs, prefs, avoid=brand_avoid)
        if not listing:
            cands = [u for u in hrefs if prefs[0].split("-")[-1] in u.lower()][:6]
            print(f"[ryansX:{label}] no listing; candidates={cands}", flush=True)
            continue
        u = listing.rstrip("/") + "?page=2"
        time.sleep(DELAY)
        try:
            items = cf.ryans_cards(cf.fetch(u), base, label)
        except Exception as e:  # noqa: BLE001
            print(f"[ryansX:{label}] fetch failed: {e}", flush=True)
            continue
        print(f"[ryansX:{label}] {u} -> {len(items)} cards", flush=True)
        out.extend(items)
    return out


def gadgetnova_expand():
    base = "https://gadgetnovabd.com"
    targets = [
        ("keyboard", "/product-category/keyboards/"), ("mouse", "/product-category/mouse/"),
        ("headset", "/product-category/headsets/"), ("earbuds", "/product-category/gadgets/earbuds/"),
        ("speaker", "/product-category/speaker/"), ("monitor", "/product-category/monitors/"),
        ("gamepad", "/product-category/gamepads/"), ("iem", "/product-category/iem/"),
    ]
    out, seen = [], set()
    for label, path in targets:
        for pg in (3, 4):
            u = base + path + f"page/{pg}/"
            time.sleep(DELAY)
            try:
                items = cf.gadgetnova_cards(cf.fetch(u), base, label)
            except Exception as e:  # noqa: BLE001
                print(f"[gadgetnovaX:{label}] p{pg} failed: {e}", flush=True)
                continue
            added = 0
            for it in items:
                if it["url"] not in seen:
                    seen.add(it["url"])
                    out.append(it)
                    added += 1
            print(f"[gadgetnovaX:{label}] page{pg} -> {len(items)} cards (+{added} new)", flush=True)
            if not items:
                break
    return out


def main():
    pools = {}
    for runner, key in [(startech_expand, "startech"), (ryans_expand, "ryans"), (gadgetnova_expand, "gadgetnova")]:
        print(f"\n=== expand {key} ===", flush=True)
        try:
            pools[key] = runner()
        except Exception as e:  # noqa: BLE001
            print(f"{key} expand FAILED: {e}", flush=True)
            pools[key] = []
        print(f"{key} expand offers: {len(pools[key])}", flush=True)

    data = json.loads((RAW / "full_pool.json").read_text(encoding="utf-8"))
    by_key = {p["key"]: p for p in data["products"]}
    added = 0
    for site, items in pools.items():
        for it in items:
            if not it["name"] or len(it["name"]) < 8:
                continue
            k = cf.norm_key(it["name"], it["category_target"])
            rec = by_key.get(k)
            if rec is None:
                rec = {"key": k, "name": it["name"], "category_target": it["category_target"],
                       "brand_guess": cf.brand_guess(it["name"]), "old_flag": bool(cf.OLD_RE.search(it["name"])), "offers": []}
                by_key[k] = rec
            offer = {x: it.get(x) for x in ("site", "url", "price_bdt", "price_max_bdt", "price_old_bdt", "image_url")}
            offer["site"] = site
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
        "- Sites: StarTech, Ryans, Techland, Gadget Nova (requests) + EZ Gadgets, Tech Diversity, Vibe Gaming (browser DOM). Expansion toward ~2000 via extra listing pages.",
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
    print(f"\nexpansion added={added} total_offers={total_offers} deduped={len(products)} old={old_count} by_site={dict(by_site)}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
