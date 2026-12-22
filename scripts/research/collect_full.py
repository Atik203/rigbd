#!/usr/bin/env python3
"""RigBd full research collection (multi-site, listing-level pool).

Sites: StarTech (primary), Ryans, Techland (clean first pages only),
GadgetNova. Factual listing fields only (name, price, url, image URL
metadata, snippet); no image files downloaded, no detail-page dumps.
Vibe Gaming is Cloudflare-blocked for requests -> handled in a browser pass.

Dedupes by normalized name+category across sites (keeping every source
offer), flags old/discontinued SKUs, and writes:
  research/raw/full_pool.json  (deduped products with source offers)
  research/raw/full_pool.csv   (one row per source offer, for Excel review)
  research/FULL_REVIEW.md      (counts + samples)
Rate-limited >=1.5s/request, identifiable UA, robots-disallowed URL
patterns skipped per site.
"""
import csv
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "research" / "raw"
DELAY = 1.5
AMOUNT_RE = re.compile(r"(?:Tk|৳)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:Tk|৳)")
OLD_RE = re.compile(r"rebox|discontinued|refurbished|\bused\b", re.I)
BRANDS = ["AMD", "Intel", "NVIDIA", "ASUS", "MSI", "Gigabyte", "ASRock", "Corsair", "G.Skill", "Samsung", "WD", "Seagate", "Kingston", "Crucial", "Logitech", "Razer", "HP", "Lenovo", "Dell", "Apple", "Acer", "Walton", "AULA", "Fantech", "Redragon", "HyperX", "SteelSeries", "Cooler Master", "DeepCool", "Antec", "Seasonic", "EVGA", "Zotac", "Colorful", "Biostar", "ViewSonic", "LG", "BenQ", "AOC", "Gigasonic"]

session = requests.Session()
session.headers.update({
    "User-Agent": "RigBdResearch/0.1 (academic demo collector; respectful rate-limited)",
    "Accept-Language": "en-US,en;q=0.8",
})


def fetch(url):
    resp = session.get(url, timeout=30)
    resp.raise_for_status()
    return BeautifulSoup(resp.text, "lxml")


def amounts(text):
    out = []
    for m in AMOUNT_RE.finditer(text or ""):
        raw = (m.group(1) or m.group(2)).replace(",", "")
        try:
            out.append(int(float(raw)))
        except ValueError:
            pass
    return out


def all_hrefs(soup, base):
    seen, out = set(), []
    for a in soup.find_all("a", href=True):
        full = urljoin(base, a["href"])
        if full not in seen:
            seen.add(full)
            out.append(full)
    return out


def pick(urls, prefs, avoid=()):
    for pref in prefs:
        for u in urls:
            if pref in u.lower() and not any(b in u.lower() for b in avoid):
                return u
    return None


# ---------------------------------------------------------------- StarTech
def startech_cards(soup, base, label):
    items = []
    for card in soup.select("div.p-item"):
        a = card.select_one("h4.p-item-name a") or card.find("a", href=True)
        if not a:
            continue
        name = " ".join(a.get_text(" ", strip=True).split())
        url = urljoin(base, a["href"])
        price_el = card.select_one(".price-new")
        amts = amounts(price_el.get_text(" ", strip=True)) if price_el else []
        details = card.select_one(".p-item-details")
        snippet = " ".join(details.get_text(" ", strip=True).split())[:400] if details else ""
        if not amts:
            amts = amounts(snippet)
        img = card.find("img")
        src = (img.get("data-src") or img.get("src")) if img else ""
        items.append({"site": "startech", "category_target": label, "name": name, "url": url,
                      "price_bdt": amts[0] if amts else None, "image_url": urljoin(base, src) if src else None,
                      "snippet": snippet})
    return items


def run_startech():
    base = "https://www.startech.com.bd"
    home = fetch(base + "/")
    hrefs = all_hrefs(home, base)
    targets = [
        ("processor", ["/component/processor"]), ("motherboard", ["/component/motherboard"]),
        ("ram", ["/component/ram"]), ("graphics-card", ["/component/graphics-card"]),
        ("storage", ["solid-state-drive", "hard-disk-drive", "/storage"]),
        ("psu", ["power-supply"]), ("case", ["casing", "computer-case"]),
        ("cooler", ["cpu-cooler", "/cooler"]), ("monitor", ["/monitor"]),
        ("laptop", ["laptop"]), ("keyboard", ["keyboard"]), ("mouse", ["mouse"]),
        ("headset", ["headset", "headphone"]),
    ]
    out = []
    for label, prefs in targets:
        listing = pick(hrefs, prefs)
        if not listing:
            print(f"[startech:{label}] no listing discovered", flush=True)
            continue
        pages = [listing, listing.rstrip("/") + "?page=2", listing.rstrip("/") + "?sort=p.price-DESC"]
        seen = set()
        for u in pages:
            time.sleep(DELAY)
            try:
                items = startech_cards(fetch(u), base, label)
            except Exception as e:  # noqa: BLE001
                print(f"[startech:{label}] fetch failed {u}: {e}", flush=True)
                continue
            for it in items:
                if it["url"] not in seen:
                    seen.add(it["url"])
                    out.append(it)
            print(f"[startech:{label}] {u} -> {len(items)} cards", flush=True)
    return out


# ------------------------------------------------------------------ Ryans
def ryans_cards(soup, base, label):
    items = []
    for card in soup.select("div.category-single-product"):
        a = card.select_one("span.list-view-text a") or card.select_one("span.product-name a")
        if not a:
            continue
        name = " ".join(a.get_text(" ", strip=True).split())
        name = re.sub(r"\s*\d{2}\.\d{2}\.\d{3}\.\d+\s*$", "", name).strip()
        price_el = card.select_one("a.pr-text")
        amts = amounts(price_el.get_text(" ", strip=True)) if price_el else amounts(card.get_text(" ", strip=True))
        img = card.find("img")
        src = (img.get("data-src") or img.get("src")) if img else ""
        items.append({"site": "ryans", "category_target": label, "name": name,
                      "url": urljoin(base, a["href"]), "price_bdt": amts[0] if amts else None,
                      "image_url": urljoin(base, src) if src.startswith("/") else (src or None),
                      "snippet": " ".join(card.get_text(" ", strip=True).split())[:300]})
    return items


def run_ryans():
    base = "https://www.ryans.com"
    home = fetch(base + "/")
    hrefs = [u for u in all_hrefs(home, base) if "?" not in u]
    brand_avoid = ("-asus", "-hp-", "-lenovo", "-dell", "-acer", "-msi-", "-gigabyte", "-apple")
    targets = [
        ("processor", ["desktop-component-processor"]),
        ("motherboard", ["desktop-component-motherboard"]),
        ("ram", ["desktop-component-ram"]),
        ("graphics-card", ["desktop-component-graphics", "graphics-card"]),
        ("storage", ["desktop-component-storage", "solid-state-drive"]),
        ("psu", ["desktop-component-power-supply"]),
        ("case", ["desktop-component-casing", "casing"]),
        ("cooler", ["desktop-component-cooler", "cpu-cooler"]),
        ("monitor", ["/category/monitor", "computer-monitor"]),
        ("laptop", ["laptop-all-laptop"]),
        ("keyboard", ["keyboard"]), ("mouse", ["mouse"]), ("headset", ["headset", "headphone"]),
    ]
    out = []
    for label, prefs in targets:
        listing = pick(hrefs, prefs, avoid=brand_avoid)
        if not listing:
            print(f"[ryans:{label}] no listing discovered", flush=True)
            continue
        time.sleep(DELAY)
        try:
            items = ryans_cards(fetch(listing), base, label)
        except Exception as e:  # noqa: BLE001
            print(f"[ryans:{label}] fetch failed: {e}", flush=True)
            continue
        print(f"[ryans:{label}] {listing} -> {len(items)} cards", flush=True)
        out.extend(items)
    return out


# --------------------------------------------------------------- Techland
def techland_cards(soup, base, label):
    items = []
    for card in soup.select(".v2-card-lift"):
        a = card.select_one("h3 a, h2 a") or card.find("a", href=True)
        if not a:
            continue
        name = " ".join(a.get_text(" ", strip=True).split())
        if len(name) < 10:
            anchors = [x for x in card.find_all("a", href=True) if len(" ".join(x.get_text(" ", strip=True).split())) >= 10]
            if not anchors:
                continue
            a = max(anchors, key=lambda x: len(" ".join(x.get_text(" ", strip=True).split())))
            name = " ".join(a.get_text(" ", strip=True).split())
        name = re.sub(r"^View\s+", "", name)
        text = card.get_text(" ", strip=True)
        text = re.sub(r"Save:\s*(?:৳|Tk)\s*[\d,]+", "", text)
        amts = amounts(text)
        img = card.find("img")
        src = (img.get("data-src") or img.get("src")) if img else ""
        items.append({"site": "techland", "category_target": label, "name": name,
                      "url": urljoin(base, a["href"]), "price_bdt": amts[0] if amts else None,
                      "price_old_bdt": amts[1] if len(amts) > 1 else None,
                      "image_url": urljoin(base, src) if src else None,
                      "snippet": " ".join(text.split())[:300]})
    return items


def run_techland():
    base = "https://www.techlandbd.com"
    home = fetch(base + "/")
    hrefs = [u for u in all_hrefs(home, base) if "?" not in u]  # robots: no query URLs
    targets = [
        ("processor", ["/pc-components/processor"]), ("motherboard", ["/pc-components/motherboard"]),
        ("ram", ["shop-desktop-ram", "/pc-components/ram"]),
        ("graphics-card", ["/pc-components/graphics-card"]),
        ("storage", ["solid-state-drive", "hard-disk"]),
        ("psu", ["power-supply"]), ("case", ["computer-case", "casing"]),
        ("cooler", ["cpu-cooler", "/cooler"]),
        ("monitor", ["computer-monitor", "monitor-and-display"]),
        ("laptop", ["shop-laptop-computer", "/laptop"]),
        ("keyboard", ["keyboard"]), ("mouse", ["mouse"]), ("headset", ["headset", "headphone"]),
    ]
    out = []
    for label, prefs in targets:
        listing = pick(hrefs, prefs)
        if not listing:
            print(f"[techland:{label}] no listing discovered", flush=True)
            continue
        time.sleep(DELAY)
        try:
            items = techland_cards(fetch(listing), base, label)
        except Exception as e:  # noqa: BLE001
            print(f"[techland:{label}] fetch failed: {e}", flush=True)
            continue
        print(f"[techland:{label}] {listing} -> {len(items)} cards", flush=True)
        out.extend(items)
    return out


# ------------------------------------------------------------- GadgetNova
def gadgetnova_cards(soup, base, label):
    items = []
    for card in soup.select(".wd-product-wrapper"):
        a = card.select_one("h3.wd-entities-title a") or card.find("a", href=True)
        if not a:
            continue
        name = " ".join(a.get_text(" ", strip=True).split())
        amts = amounts(card.get_text(" ", strip=True))
        img = card.find("img")
        src = ""
        if img:
            src = img.get("data-src") or img.get("src") or ""
            if not src and img.get("srcset"):
                src = img["srcset"].split(",")[0].strip().split(" ")[0]
        items.append({"site": "gadgetnova", "category_target": label, "name": name,
                      "url": urljoin(base, a["href"]),
                      "price_bdt": amts[0] if amts else None,
                      "price_max_bdt": amts[-1] if len(amts) > 1 else None,
                      "image_url": urljoin(base, src) if src else None,
                      "snippet": " ".join(card.get_text(" ", strip=True).split())[:300]})
    return items


def run_gadgetnova():
    base = "https://gadgetnovabd.com"
    targets = [
        ("keyboard", "/product-category/keyboards/"), ("mouse", "/product-category/mouse/"),
        ("headset", "/product-category/headsets/"), ("earbuds", "/product-category/gadgets/earbuds/"),
        ("speaker", "/product-category/speaker/"), ("monitor", "/product-category/monitors/"),
        ("gamepad", "/product-category/gamepads/"), ("iem", "/product-category/iem/"),
    ]
    out, seen = [], set()
    for label, path in targets:
        for suffix in ("", "page/2/"):
            url = base + path + suffix
            time.sleep(DELAY)
            try:
                items = gadgetnova_cards(fetch(url), base, label)
            except Exception as e:  # noqa: BLE001
                print(f"[gadgetnova:{label}] fetch failed {url}: {e}", flush=True)
                continue
            added = 0
            for it in items:
                if it["url"] not in seen:
                    seen.add(it["url"])
                    out.append(it)
                    added += 1
            print(f"[gadgetnova:{label}] {url} -> {len(items)} cards (+{added} new)", flush=True)
            if not items:
                break
    return out


# ------------------------------------------------------------------ merge
def norm_key(name, category):
    s = name.lower()
    s = re.sub(r"\(\s*(oem|tray|rebox|discontinued)[^)]*\)", "", s)
    s = re.sub(r"\s*-\s*(oem|tray)\s*$", "", s)
    s = re.sub(r"\b\d{2}\.\d{2}\.\d{3}\.\d+\b", "", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return f"{category}|{s}"


def brand_guess(name):
    up = name.upper()
    for b in BRANDS:
        if b.upper() in up:
            return b
    return name.split()[0] if name.split() else ""


def main():
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    pools = {}
    for runner, key in [(run_startech, "startech"), (run_ryans, "ryans"), (run_techland, "techland"), (run_gadgetnova, "gadgetnova")]:
        print(f"\n=== {key} ===", flush=True)
        try:
            pools[key] = runner()
        except Exception as e:  # noqa: BLE001
            print(f"{key} RUN FAILED: {e}", flush=True)
            pools[key] = []
        print(f"{key}: {len(pools[key])} offers", flush=True)

    merged = {}
    for site, items in pools.items():
        for it in items:
            if not it["name"] or len(it["name"]) < 8:
                continue
            k = norm_key(it["name"], it["category_target"])
            rec = merged.setdefault(k, {
                "key": k, "name": it["name"], "category_target": it["category_target"],
                "brand_guess": brand_guess(it["name"]),
                "old_flag": bool(OLD_RE.search(it["name"])),
                "offers": [],
            })
            rec["offers"].append({x: it.get(x) for x in ("site", "url", "price_bdt", "price_max_bdt", "price_old_bdt", "image_url")})
            if len(it["name"]) < len(rec["name"]):
                rec["name"] = it["name"]
    products = sorted(merged.values(), key=lambda r: (r["category_target"], r["name"].lower()))
    total_offers = sum(len(p["offers"]) for p in products)
    old_count = sum(1 for p in products if p["old_flag"])

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "note": "Research pool: factual listing fields + image URL metadata. No image files downloaded. Publish only rewritten/curated seed data with licensed images.",
        "target": "~1000 product pool across sites, latest/current first; old/rebox/discontinued flagged",
        "counts_raw_by_site": {k: len(v) for k, v in pools.items()},
        "count_offers_total": total_offers,
        "count_deduped_products": len(products),
        "count_old_flagged": old_count,
        "products": products,
    }
    (RAW_DIR / "full_pool.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    with open(RAW_DIR / "full_pool.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["dedup_key", "name", "category", "brand_guess", "old_flag", "site", "price_bdt", "url", "image_url"])
        for p in products:
            for o in p["offers"]:
                w.writerow([p["key"], p["name"], p["category_target"], p["brand_guess"], p["old_flag"], o["site"], o.get("price_bdt"), o["url"], o.get("image_url") or ""])

    lines = [
        "# RigBd — Full research pool (REVIEW ONLY, private)",
        "",
        f"- Generated: {payload['generated_at']}",
        f"- Raw offers by site: {payload['counts_raw_by_site']}",
        f"- Total offers: {total_offers} · Deduped products: {len(products)} · Old/rebox flagged: {old_count}",
        "- Dedup key: normalized name + category (offers from every site kept per product).",
        "- Vibe Gaming pending browser pass (Cloudflare blocks requests).",
        "",
    ]
    cats = sorted(set(p["category_target"] for p in products))
    for cat in cats:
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
    print(f"\nDONE offers={total_offers} deduped={len(products)} old_flagged={old_count}", flush=True)
    print("Wrote research/raw/full_pool.json, full_pool.csv, research/FULL_REVIEW.md", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
