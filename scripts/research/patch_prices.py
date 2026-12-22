"""Fill null listing prices from already-collected snippet/detail specs; regen review sheet."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "research" / "raw" / "startech_pilot_bs4.json"
PRICE_RE = re.compile(r"([\d,]{3,})\s*৳")

data = json.loads(RAW.read_text(encoding="utf-8"))
filled = 0
for p in data["products"]:
    if p.get("price_bdt") is None:
        for src in (p.get("listing_snippet", ""), p.get("specs_sample", {}).get("Price", "")):
            m = PRICE_RE.search(src or "")
            if m:
                p["price_bdt"] = int(m.group(1).replace(",", ""))
                filled += 1
                break
RAW.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
remaining = sum(1 for p in data["products"] if p.get("price_bdt") is None)
print(f"filled={filled} remaining_null={remaining} total={len(data['products'])}")

lines = [
    "# RigBd — StarTech pilot BS4 (REVIEW ONLY, private research)",
    "",
    f"- Fetched: {data['fetched_at']} · Products: {len(data['products'])}",
    "- Factual research references only — published seed data must be rewritten with licensed images. Image links hotlink source for preview only.",
    "",
]
current = None
for prod in data["products"]:
    if prod["category_target"] != current:
        current = prod["category_target"]
        lines += [f"## {current}", "", "| Product | Price (BDT) | Image | Spec keys |", "|---|---|---|---|"]
    img = f"[image]({prod['image_url']})" if prod.get("image_url") else "—"
    keys = ", ".join(list(prod.get("specs_sample", {}).keys())[:6]) or "—"
    lines.append(f"| [{prod['name'].replace('|','/')}]({prod['url']}) | {prod['price_bdt']} | {img} | {keys} |")
    lines.append("")
(ROOT / "research" / "REVIEW_BS4.md").write_text("\n".join(lines), encoding="utf-8")
print("review sheet regenerated")
