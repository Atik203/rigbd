#!/usr/bin/env python3
"""RigBd pilot research collector v2 (requests + BeautifulSoup, StarTech).

Same compliance rules as collect_pilot.py: public pages only, robots.txt
respected (query-string search/product_id URLs skipped), >=1.5s delays,
identifiable UA, factual fields + image URL metadata only (no downloads).
Outputs research/raw/startech_pilot_bs4.json + research/REVIEW_BS4.md so the
stdlib and BS4 extractions can be compared before choosing the Phase-1 parser.
"""
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

BASE = "https://www.startech.com.bd"
DELAY = 1.5
ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "research" / "raw"
PRICE_RE = re.compile(r"([\d,]{3,})\s*৳")
NAV_BLACKLIST = ("/account", "/cart", "/checkout", "/login", "/register", "/compare")

session = requests.Session()
session.headers.update({
    "User-Agent": "RigBdResearch/0.1 (academic demo collector; respectful rate-limited)",
    "Accept-Language": "en-US,en;q=0.8",
})


def fetch(url: str) -> BeautifulSoup:
    resp = session.get(url, timeout=30)
    resp.raise_for_status()
    try:
        return BeautifulSoup(resp.text, "lxml")
    except Exception:
        return BeautifulSoup(resp.text, "html.parser")


def discover(soup: BeautifulSoup):
    found = []
    for a in soup.find_all("a", href=True):
        href = a["href"].lower()
        if any(k in href for k in ("processor", "motherboard", "ram", "graphics", "monitor", "laptop", "component")):
            full = urljoin(BASE, a["href"])
            if "?" not in full and full not in found:
                found.append(full)
    return found


def pick(urls, tokens):
    for tok in tokens:
        for u in urls:
            if tok in u.lower() and "?" not in u:
                return u
    return None


def card_price_and_img(anchor):
    node = anchor
    for _ in range(7):
        node = node.parent
        if node is None:
            break
        text = node.get_text(" ", strip=True)
        m = PRICE_RE.search(text)
        if m:
            img = node.find("img")
            src = ""
            if img:
                src = img.get("data-src") or img.get("src") or ""
            return int(m.group(1).replace(",", "")), (urljoin(BASE, src) if src else None)
    return None, None


def extract_products(soup: BeautifulSoup, limit=12):
    """StarTech cards: div.p-item > h4.p-item-name a, span.price-new, div.p-item-img img."""
    products, seen = [], set()
    for card in soup.select("div.p-item"):
        a = card.select_one("h4.p-item-name a") or card.find("a", href=True)
        if not a:
            continue
        name = " ".join(a.get_text(" ", strip=True).split())
        url = urljoin(BASE, a["href"])
        if len(name) < 12 or url in seen or "?" in url:
            continue
        seen.add(url)
        price = None
        price_el = card.select_one(".price-new")
        if price_el:
            m = PRICE_RE.search(price_el.get_text(" ", strip=True))
            if m:
                price = int(m.group(1).replace(",", ""))
        img_url = None
        img = card.find("img")
        if img:
            src = img.get("data-src") or img.get("src") or ""
            img_url = urljoin(BASE, src) if src else None
        details = card.select_one(".p-item-details")
        snippet = " ".join(details.get_text(" ", strip=True).split())[:400] if details else ""
        if price is None and snippet:
            m = PRICE_RE.search(snippet)
            if m:
                price = int(m.group(1).replace(",", ""))
        products.append({
            "name": name,
            "url": url,
            "price_bdt": price,
            "image_url": img_url,
            "listing_snippet": snippet,
        })
        if len(products) >= limit:
            break
    return products


def extract_specs(soup: BeautifulSoup, max_keys=18):
    specs = {}
    for tr in soup.find_all("tr"):
        cells = [c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])]
        if len(cells) >= 2:
            k = " ".join(cells[0].split())
            v = " ".join(cells[1].split())
            if 2 <= len(k) <= 80 and 0 < len(v) <= 200:
                specs[k] = v
        if len(specs) >= max_keys:
            break
    return specs


TARGETS = [
    ("processor", ["processor"]),
    ("motherboard", ["motherboard"]),
    ("ram", ["/ram", "memory"]),
    ("graphics-card", ["graphics-card", "graphic-card", "graphics_card", "vga"]),
    ("monitor", ["monitor"]),
    ("laptop", ["laptop"]),
]


def main():
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    print("Discovering categories from homepage...", flush=True)
    cats = discover(fetch(BASE + "/"))
    print(f"Discovered {len(cats)} candidate URLs", flush=True)

    collected = []
    for label, tokens in TARGETS:
        listing = pick(cats, tokens)
        if not listing:
            print(f"[{label}] no listing discovered", flush=True)
            continue
        print(f"[{label}] {listing}", flush=True)
        time.sleep(DELAY)
        try:
            soup = fetch(listing)
        except Exception as e:  # noqa: BLE001
            print(f"[{label}] fetch failed: {e}", flush=True)
            continue
        products = extract_products(soup)
        print(f"[{label}] parsed {len(products)} products", flush=True)
        for prod in products[:5]:
            time.sleep(DELAY)
            try:
                prod["specs_sample"] = extract_specs(fetch(prod["url"]))
            except Exception as e:  # noqa: BLE001
                prod["specs_sample"] = {"_error": str(e)}
            prod["category_target"] = label
            prod["source"] = "startech.com.bd"
            collected.append(prod)

    out = {
        "source": "StarTech (startech.com.bd) public pages",
        "parser": "requests + BeautifulSoup (lxml)",
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "note": "Factual research fields + image URL metadata only. No image files downloaded; publish only rewritten data with licensed images.",
        "count": len(collected),
        "products": collected,
    }
    (RAW_DIR / "startech_pilot_bs4.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        "# RigBd — StarTech pilot BS4 (REVIEW ONLY, private research)",
        "",
        f"- Fetched: {out['fetched_at']} · Products: {len(collected)}",
        "- Factual research references only — published seed data must be rewritten with licensed images. Image links hotlink source for preview only.",
        "",
    ]
    current = None
    for prod in collected:
        if prod["category_target"] != current:
            current = prod["category_target"]
            lines += [f"## {current}", "", "| Product | Price (BDT) | Image | Spec keys |", "|---|---|---|---|"]
        img = f"[image]({prod['image_url']})" if prod.get("image_url") else "—"
        keys = ", ".join(list(prod.get("specs_sample", {}).keys())[:6]) or "—"
        lines.append(f"| [{prod['name'].replace('|','/')}]({prod['url']}) | {prod['price_bdt']} | {img} | {keys} |")
        lines.append("")
    (ROOT / "research" / "REVIEW_BS4.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Saved {len(collected)} products (BS4) -> research/raw/startech_pilot_bs4.json", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
