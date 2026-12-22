import requests
from bs4 import BeautifulSoup

SITES = {
    "ezgadgets": "https://ggezgadgets.com/",
    "techdiversity": "https://techdiversitybd.com/",
}
KEYS = ("processor", "motherboard", "ram", "graphics", "storage", "ssd", "power", "casing", "cooler", "monitor", "laptop", "keyboard", "mouse", "headphone", "headset", "smartwatch", "earbud", "speaker", "gaming", "shop", "category", "product-category", "component")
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
    print("status", status, "title", (soup.title.get_text(strip=True)[:90] if soup.title else None))
    hrefs = []
    for a in soup.find_all("a", href=True):
        h = a["href"].lower()
        if any(k in h for k in KEYS) and a["href"] not in hrefs:
            hrefs.append(a["href"])
    print(f"keyword hrefs ({len(hrefs)}):")
    for h in hrefs[:25]:
        print("  ", h)
    probe = None
    for tok in ("processor", "laptop", "shop", "category", "product-category"):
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
            for sel in ("li.product", ".wd-product-wrapper", "div.p-item", ".v2-card-lift", ".product-card", "a.pr-text"):
                print(f"  {sel}: {len(ls.select(sel))}")
            shown, seen = 0, set()
            for el in ls.find_all(True):
                if el.name in ("script", "style"):
                    continue
                cls = " ".join(el.get("class", []))
                low = cls.lower()
                if cls and any(k in low for k in ("product", "item", "card")) and cls not in seen:
                    txt = " ".join(el.get_text(" ", strip=True).split())
                    if len(txt) > 30:
                        seen.add(cls)
                        print(f"  card? {el.name} class={cls!r} text={txt[:170]!r}")
                        shown += 1
                if shown >= 4:
                    break
        except Exception as e:
            print(" LISTING FAIL", e)
