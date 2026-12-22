import re
import requests
from bs4 import BeautifulSoup

SITES = {
    "ryans": "https://www.ryans.com/",
    "vibe": "https://vibegaming.com.bd/",
    "gadgetnova": "https://gadgetnovabd.com/",
    "techland": "https://www.techlandbd.com/",
}
KEYS = ("processor", "motherboard", "ram", "graphics", "storage", "ssd", "power", "psu", "casing", "case", "cooler", "monitor", "laptop", "keyboard", "mouse", "headphone", "headset", "smartwatch", "earbud", "speaker", "gaming", "shop", "category", "component")
HDR = {"User-Agent": "RigBdResearch/0.1 (academic demo collector)"}


def get(url):
    r = requests.get(url, timeout=30, headers=HDR)
    return r.status_code, BeautifulSoup(r.text, "lxml")


for name, home in SITES.items():
    print(f"\n===== {name} {home} =====")
    try:
        status, soup = get(home)
    except Exception as e:
        print("HOME FAIL", e)
        continue
    print("status", status, "title", soup.title.get_text(strip=True)[:80] if soup.title else None)
    hrefs = []
    for a in soup.find_all("a", href=True):
        h = a["href"].lower()
        if any(k in h for k in KEYS) and h not in hrefs:
            hrefs.append(a["href"])
    print(f"keyword hrefs ({len(hrefs)}):")
    for h in hrefs[:25]:
        print("  ", h)
    # probe first plausible listing: prefer processor/laptop/shop/category hrefs
    probe = None
    for tok in ("processor", "laptop", "shop", "category"):
        for h in hrefs:
            if tok in h.lower() and "?" not in h:
                probe = h if h.startswith("http") else home.rstrip("/") + (h if h.startswith("/") else "/" + h)
                break
        if probe:
            break
    print("probe listing:", probe)
    if probe:
        try:
            st, ls = get(probe)
            print(" listing status", st)
            print(" counts: li.product=", len(ls.select("li.product")), " div.p-item=", len(ls.select("div.p-item")), " product-thumb=", len(ls.select(".product-thumb")))
            shown = 0
            seen_cls = set()
            for el in ls.find_all(True):
                cls = " ".join(el.get("class", []))
                low = cls.lower()
                if cls and any(k in low for k in ("product", "item", "card")) and cls not in seen_cls:
                    seen_cls.add(cls)
                    txt = " ".join(el.get_text(" ", strip=True).split())[:160]
                    if len(txt) > 20:
                        print(f"  card? {el.name} class={cls!r} text={txt!r}")
                        shown += 1
                if shown >= 5:
                    break
            prices = [n.get_text(strip=True) for n in ls.find_all(True) if n.string and re.search(r"\d{3,}\s*৳|৳\s*\d|BDT|\b\d{3,}\b", n.string or "")][:4]
            print(" price-ish samples:", prices)
        except Exception as e:
            print(" LISTING FAIL", e)
