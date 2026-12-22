#!/usr/bin/env python3
"""RigBd pilot research collector (StarTech public pages, factual fields only).

Collects product name / price / URL / image URL (metadata link only, no image
file is downloaded) and spec-table key-values from public listing+detail pages.
Respects robots.txt (Allow: / for public pages; query-string search/product_id
URLs are skipped), rate-limited >=1.5s between requests, identifiable UA.
Raw output is private research material (gitignored later): research/raw/.
Published seed data must be rewritten by the team with licensed images.
"""
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin

BASE = "https://www.startech.com.bd"
UA = "RigBdResearch/0.1 (academic demo collector; respectful rate-limited)"
DELAY = 1.5
ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "research" / "raw"
PRICE_RE = re.compile(r"৳\s*([\d,]{3,})")
NAV_BLACKLIST = ("/account", "/cart", "/checkout", "/login", "/register", "/compare")


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.8"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", "ignore")


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.order = 0
        self.anchors = []   # {order, href, cls, text}
        self.images = []    # {order, src, alt}
        self.prices = []    # {order, value}
        self.rows = []      # spec table rows: [cell, cell, ...]
        self._a_stack = []
        self._in_tr = False
        self._cells = []
        self._cell_parts = None

    def handle_starttag(self, tag, attrs):
        self.order += 1
        a = dict(attrs)
        if tag == "a":
            self._a_stack.append({"order": self.order, "href": a.get("href", ""), "cls": a.get("class", ""), "parts": []})
        elif tag == "img":
            self.images.append({"order": self.order, "src": a.get("src", ""), "alt": a.get("alt", "")})
        elif tag == "tr":
            self._in_tr = True
            self._cells = []
        elif tag in ("td", "th") and self._in_tr:
            self._cell_parts = []

    def handle_data(self, data):
        text = data.strip()
        if not text:
            return
        self.order += 1
        if self._a_stack:
            self._a_stack[-1]["parts"].append(text)
        m = PRICE_RE.fullmatch(text.replace(" ", ""))
        if m:
            self.prices.append({"order": self.order, "value": int(m.group(1).replace(",", ""))})
        if self._cell_parts is not None:
            self._cell_parts.append(text)

    def handle_endtag(self, tag):
        if tag == "a" and self._a_stack:
            rec = self._a_stack.pop()
            rec["text"] = " ".join(rec.pop("parts")).strip()
            self.anchors.append(rec)
        elif tag in ("td", "th") and self._cell_parts is not None:
            self._cells.append(" ".join(self._cell_parts).strip())
            self._cell_parts = None
        elif tag == "tr" and self._in_tr:
            if len(self._cells) >= 2:
                self.rows.append(self._cells[:2])
            self._in_tr = False
            self._cells = []


def parse(html: str) -> PageParser:
    p = PageParser()
    p.feed(html)
    p.anchors.sort(key=lambda x: x["order"])
    return p


def discover_categories(homepage_html: str):
    p = parse(homepage_html)
    found = []
    for a in p.anchors:
        href = a["href"]
        low = href.lower()
        if any(k in low for k in ("processor", "motherboard", "ram", "graphics", "monitor", "laptop", "component")):
            full = urljoin(BASE, href)
            if "?" not in full and full not in found:
                found.append(full)
    return found


def pick_listing(urls, tokens):
    for tok in tokens:
        for u in urls:
            if tok in u.lower() and "?" not in u:
                return u
    return None


def extract_products(page: PageParser, limit=12):
    cands = []
    for a in page.anchors:
        href = a["href"]
        text = a["text"]
        if len(text) < 12 or href.startswith(("javascript:", "#")):
            continue
        if any(b in href for b in NAV_BLACKLIST):
            continue
        cls = a["cls"].lower()
        if not any(k in cls for k in ("p-item-name", "product-name", "p-name", "name", "title")) and "/product/" not in href:
            # StarTech product links also appear as plain anchors; keep slug-like links with long text
            if not re.search(r"/[a-z0-9][a-z0-9\-]+$", href.rstrip("/").lower()):
                continue
        cands.append(a)
    products = []
    seen_urls = set()
    for idx, a in enumerate(cands):
        url = urljoin(BASE, a["href"])
        if url in seen_urls or "?" in url:
            continue
        seen_urls.add(url)
        nxt = cands[idx + 1]["order"] if idx + 1 < len(cands) else 10**9
        price = next((pr["value"] for pr in page.prices if a["order"] < pr["order"] < nxt + 40), None)
        img = None
        for im in page.images:
            if im["order"] <= a["order"]:
                img = im["src"]
        products.append({
            "name": " ".join(a["text"].split()),
            "url": url,
            "price_bdt": price,
            "image_url": urljoin(BASE, img) if img else None,
        })
        if len(products) >= limit:
            break
    return products


def extract_specs(page: PageParser, max_keys=18):
    specs = {}
    for k, v in page.rows:
        k = " ".join(k.split())
        v = " ".join(v.split())
        if 2 <= len(k) <= 80 and 0 < len(v) <= 200 and k.lower() not in ("specification", "key features"):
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
    print("Fetching homepage for category discovery...", flush=True)
    home = fetch(BASE + "/")
    cats = discover_categories(home)
    (RAW_DIR / "discovery.json").write_text(json.dumps(cats, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Discovered {len(cats)} candidate category URLs", flush=True)

    collected = []
    for label, tokens in TARGETS:
        listing_url = pick_listing(cats, tokens)
        if not listing_url:
            print(f"[{label}] no listing URL discovered", flush=True)
            continue
        print(f"[{label}] listing: {listing_url}", flush=True)
        time.sleep(DELAY)
        try:
            page = parse(fetch(listing_url))
        except Exception as e:  # noqa: BLE001
            print(f"[{label}] listing fetch failed: {e}", flush=True)
            continue
        products = extract_products(page, limit=12)
        print(f"[{label}] parsed {len(products)} products", flush=True)
        for prod in products[:5]:
            time.sleep(DELAY)
            try:
                detail = parse(fetch(prod["url"]))
                prod["specs_sample"] = extract_specs(detail)
            except Exception as e:  # noqa: BLE001
                prod["specs_sample"] = {"_error": str(e)}
            prod["category_target"] = label
            prod["source"] = "startech.com.bd"
            collected.append(prod)

    out = {
        "source": "StarTech (startech.com.bd) public pages",
        "robots": "Allow: / (public pages); search/product_id query URLs excluded",
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "note": "Factual research fields only. Image URLs are metadata links (no files downloaded). Publish only rewritten data with licensed images.",
        "count": len(collected),
        "products": collected,
    }
    (RAW_DIR / "startech_pilot.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        "# RigBd — StarTech pilot collection (REVIEW ONLY, private research)",
        "",
        f"- Fetched: {out['fetched_at']}",
        f"- Products collected: {len(collected)}",
        "- **Do not publish/copy:** names/prices/specs below are factual research references. Published seed data must be rewritten with licensed images (Supabase Storage). Image column hotlinks the source for your preview only.",
        "",
    ]
    current = None
    for prod in collected:
        if prod["category_target"] != current:
            current = prod["category_target"]
            lines += [f"## {current}", "", "| Product | Price (BDT) | Image (preview link) | Specs sample keys |", "|---|---|---|---|"]
        img = f"[image]({prod['image_url']})" if prod.get("image_url") else "—"
        keys = ", ".join(list(prod.get("specs_sample", {}).keys())[:6]) or "—"
        name = prod["name"].replace("|", "/")
        lines.append(f"| [{name}]({prod['url']}) | {prod['price_bdt']} | {img} | {keys} |")
        lines.append("")
    (ROOT / "research" / "REVIEW.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Saved {len(collected)} products -> research/raw/startech_pilot.json", flush=True)
    print("Review sheet -> research/REVIEW.md", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
