import requests
from bs4 import BeautifulSoup

HDR = {"User-Agent": "RigBdResearch/0.1 (academic demo collector)"}
SITES = {
    "techland_processor": "https://www.techlandbd.com/pc-components/processor",
    "gadgetnova_keyboards": "https://gadgetnovabd.com/product-category/keyboards/",
    "ryans_processor": "https://www.ryans.com/category/desktop-component-processor",
}


def get(url):
    r = requests.get(url, timeout=30, headers=HDR)
    return r.status_code, BeautifulSoup(r.text, "lxml")


for name, url in SITES.items():
    print(f"\n===== {name} {url} =====")
    try:
        status, soup = get(url)
    except Exception as e:
        print("FAIL", e)
        continue
    print("status", status)
    for sel in (".v2-card-lift", ".wd-product-wrapper", ".wd-product", "li.product", "div.p-item", ".product-card", "[class*=product-card]", "a[href*='/product/']"):
        try:
            print(f"  {sel}: {len(soup.select(sel))}")
        except Exception as e:
            print(f"  {sel}: ERR {e}")
    for sel in (".v2-card-lift", ".wd-product-wrapper"):
        cards = soup.select(sel)
        if cards:
            c = cards[0]
            print(f"  first {sel}: {' '.join(c.get_text(' ', strip=True).split())[:300]!r}")
            a = c.find("a", href=True)
            print(f"    link: {a.get('href') if a else None}")
            break
