import re
import requests
from bs4 import BeautifulSoup

url = "https://www.startech.com.bd/component/processor"
r = requests.get(url, timeout=30, headers={"User-Agent": "RigBdResearch/0.1 (academic demo collector)"})
print("status", r.status_code, "bytes", len(r.text))
soup = BeautifulSoup(r.text, "lxml")

print("\n--- anchors with Ryzen/Intel/Processor in text (first 6) ---")
shown = 0
for a in soup.find_all("a", href=True):
    t = " ".join(a.get_text(" ", strip=True).split())
    if any(k in t for k in ("Ryzen", "Intel", "Processor")) and len(t) > 12:
        chain = []
        node = a
        for _ in range(4):
            node = node.parent
            if node is None:
                break
            chain.append(f"{node.name}.{'.'.join(node.get('class', []))}")
        print(f"\nNAME={t[:120]!r}\nHREF={a.get('href')} CLASS={a.get('class')}\nCHAIN={' <- '.join(chain)}")
        shown += 1
        if shown >= 6:
            break

print("\n--- first elements with class containing p-item/product ---")
shown = 0
for el in soup.find_all(True):
    cls = " ".join(el.get("class", []))
    if cls and ("p-item" in cls or "product" in cls.lower()):
        txt = " ".join(el.get_text(" ", strip=True).split())[:200]
        print(f"{el.name} class={cls!r} text={txt!r}")
        shown += 1
        if shown >= 8:
            break

print("\n--- short elements containing ৳ price (first 8) ---")
shown = 0
for el in soup.find_all(True):
    s = el.string
    if s and "৳" in s and len(s.strip()) < 40:
        chain = []
        node = el
        for _ in range(3):
            node = node.parent
            if node is None:
                break
            chain.append(f"{node.name}.{'.'.join(node.get('class', []))}")
        print(f"{el.name} class={el.get('class')} text={s.strip()!r} chain={' <- '.join(chain)}")
        shown += 1
        if shown >= 8:
            break
