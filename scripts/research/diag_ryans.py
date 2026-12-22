import re
import requests
from bs4 import BeautifulSoup

url = "https://www.ryans.com/category/desktop-component-processor"
r = requests.get(url, timeout=30, headers={"User-Agent": "RigBdResearch/0.1 (academic demo collector)"})
print("status", r.status_code, "bytes", len(r.text))
soup = BeautifulSoup(r.text, "lxml")

print("\n--- anchors to product slugs (first 6) ---")
shown = 0
for a in soup.find_all("a", href=True):
    href = a["href"]
    if "/category/" in href or "processor" not in href.lower():
        continue
    txt = " ".join(a.get_text(" ", strip=True).split())
    if len(txt) < 10:
        continue
    chain = []
    node = a
    for _ in range(4):
        node = node.parent
        if node is None:
            break
        chain.append(f"{node.name}.{'.'.join(node.get('class', []))}")
    print(f"\nNAME={txt[:110]!r}\nHREF={href}\nCHAIN={' <- '.join(chain)}")
    card = a.find_parent(["div", "li"])
    if card:
        print("CARD TEXT:", " ".join(card.get_text(" ", strip=True).split())[:260])
    shown += 1
    if shown >= 6:
        break

print("\n--- unique classes containing product/item/card (first 20) ---")
seen = set()
for el in soup.find_all(True):
    cls = " ".join(el.get("class", []))
    low = cls.lower()
    if cls and any(k in low for k in ("product", "item", "card")) and cls not in seen:
        seen.add(cls)
        print(f"{el.name} class={cls!r}")
    if len(seen) >= 20:
        break

print("\n--- price-ish short texts (first 8) ---")
shown = 0
for el in soup.find_all(True):
    s = el.string
    if s and re.search(r"(Tk|৳)\s*[\d,]+|[\d,]+\s*(Tk|৳)", s) and len(s.strip()) < 40:
        print(f"{el.name} class={el.get('class')} text={s.strip()!r}")
        shown += 1
        if shown >= 8:
            break
