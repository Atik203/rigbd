"""Deep-fill pass for v3-excluded SKUs: full-text mining of detail pages.

Re-fetches detail pages for excluded component/laptop/monitor products and
mines labelled patterns (dimensions in mm/cm, TDP/TBP, recommended PSU,
case clearances, socket lists, M.2/SATA counts, laptop RAM/SSD/display,
monitor resolution) from spec tables + body text. Publishes only items
reaching zero missing fields; appends them to seed_catalog_v3.json and
regenerates SEED_CATALOG_V3.md. Nothing is invented: unfilled stays excluded.
"""
import importlib.util
import json
import re
import time
from collections import Counter
from pathlib import Path

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "research" / "raw"
DELAY = 1.2
COMPONENTS = {"processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"}
DETAIL_CATS = COMPONENTS | {"laptop", "monitor"}
SITE_RANK = {"startech": 0, "ryans": 1, "techland": 2, "ezgadgets": 3, "techdiversity": 4, "vibe": 5, "gadgetnova": 6}


def load_mod(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


cs = load_mod("curate_seed", ROOT / "scripts" / "research" / "curate_seed.py")
imp = load_mod("improve_specs", ROOT / "scripts" / "research" / "improve_specs.py")
fw = load_mod("fill_web", ROOT / "scripts" / "research" / "fill_web.py")

session = requests.Session()
session.headers.update({"User-Agent": "RigBdResearch/0.1 (academic demo collector; respectful rate-limited)"})


def best_offer(p):
    priced = [o for o in p["offers"] if o.get("price_bdt")]
    if not priced:
        return None
    with_img = [o for o in priced if o.get("image_url")]
    return min(with_img or priced, key=lambda o: o["price_bdt"])


def fetch_page(url):
    r = session.get(url, timeout=30)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, "lxml")
    specs = {}
    for tr in soup.find_all("tr"):
        cells = [c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])]
        if len(cells) >= 2:
            k = " ".join(cells[0].split())
            v = " ".join(cells[1].split())
            if 2 <= len(k) <= 90 and 0 < len(v) <= 300:
                specs[k] = v
        if len(specs) >= 40:
            break
    text = " ".join(soup.get_text(" ", strip=True).split())
    return specs, text


def first_int(patterns, text):
    for pat in patterns:
        m = re.search(pat, text, re.I)
        if m:
            return int(float(m.group(1).replace(",", "")))
    return None


def dimension_first_mm(text):
    m = re.search(r"(\d{2,3}(?:\.\d+)?)\s*(?:x|×|\*)\s*\d{1,3}(?:\.\d+)?\s*(?:x|×|\*)\s*\d{1,3}(?:\.\d+)?\s*(mm|cm)?", text, re.I)
    if not m:
        return None
    v = float(m.group(1))
    if m.group(2) and m.group(2).lower() == "cm":
        v *= 10
    if v < 60:  # bare numbers like 29.2 almost certainly cm
        v *= 10
    return int(round(v)) if 120 <= v <= 450 else None


def socket_list(text):
    toks = set()
    for m in re.finditer(r"LGA\s?(1851|1700|1200|115[05612]|115X|17XX|1366|2066|2011)", text, re.I):
        t = m.group(1).upper()
        if t == "115X":
            toks.update(["LGA1150", "LGA1151", "LGA1155", "LGA1156"])
        elif t == "17XX":
            toks.add("LGA1700")
        else:
            toks.add("LGA" + t)
    for m in re.finditer(r"\b(AM5|AM4|AM3|AM2)\b", text, re.I):
        toks.add(m.group(1).upper())
    return sorted(toks) or None


def mine(cat, name, text):
    """Return {field: value} mined from full page text for still-missing fields."""
    out = {}
    if cat == "graphics-card":
        lm = first_int([r"(?:graphics card length|max gpu length|gpu length|vga card length|card length)[^0-9]{0,30}(\d{3,4})\s*mm",
                        r"length[^0-9]{0,20}(\d{3,4})\s*mm"], text)
        if lm is None:
            lm = dimension_first_mm(text)
        if lm:
            out["length_mm"] = lm
        tdp = first_int([r"(?:total board power|typical board power|total graphics power|\btbp\b|\btdp\b|power consumption|graphics power)[^0-9]{0,30}(\d{2,4})\s*W"], text)
        if tdp:
            out["tdp_w"] = tdp
        psu = first_int([r"minimum system power[^0-9]{0,25}(\d{3,4})",
                         r"(?:recommended|minimum)[^0-9]{0,40}(?:psu|power supply)[^0-9]{0,25}(\d{3,4})\s*W",
                         r"(\d{3,4})\s*W[^.]{0,40}(?:power supply|psu)"],
                        text)
        if psu:
            out["recommended_psu_w"] = psu
    elif cat == "case":
        lm = first_int([r"(?:max(?:imum)?[^0-9]{0,30}(?:gpu|graphics card) length|graphics card length|max gpu length)[^0-9]{0,30}(\d{3,4})\s*mm"], text)
        if lm:
            out["max_gpu_length_mm"] = lm
        ch = first_int([r"(?:max(?:imum)?[^0-9]{0,30}(?:cpu )?cooler height|cpu cooler height|maximum cpu cooler)[^0-9]{0,30}(\d{3})\s*mm"], text)
        if ch:
            out["max_cooler_height_mm"] = ch
    elif cat == "cooler":
        socks = socket_list(text)
        if socks:
            out["supported_sockets"] = socks
    elif cat == "motherboard":
        m2 = first_int([r"(\d+)\s*x\s*(?:Turbo\s*)?M\.2"], text)
        if m2 is None:
            slots = [int(x) for x in re.findall(r"M\.2_(\d+)\s*slot", text, re.I)]
            m2 = max(slots) if slots else (1 if re.search(r"\bM\.2\b", text, re.I) else None)
        if m2:
            out["m2_slots"] = m2
        sata = first_int([r"(\d+)\s*x\s*SATA"], text)
        if sata:
            out["sata_ports"] = sata
    elif cat == "laptop":
        rm = first_int([r"RAM[^0-9]{0,25}(\d{1,2})\s*GB", r"(\d{1,2})\s*GB\s*(?:RAM|DDR)"], text)
        if rm:
            out["ram_gb"] = rm
        sm = re.search(r"(\d+(?:\.\d+)?)\s*(TB|GB)\s*(?:SSD|NVMe)", text, re.I) or re.search(r"(?:SSD|Storage)[^0-9]{0,25}(\d+)\s*(GB|TB)", text, re.I)
        if sm:
            out["storage_gb"] = int(float(sm.group(1)) * (1024 if sm.group(2).upper() == "TB" else 1))
        dm = re.search(r"Display Size[^0-9]{0,20}(\d{2}(?:\.\d)?)", text, re.I) or re.search(r"(\d{2}(?:\.\d)?)\s*(?:inch|\"|″)\s*(?:FHD|QHD|OLED|IPS|Display)", text, re.I)
        if dm:
            out["display_inch"] = float(dm.group(1))
    elif cat == "monitor":
        rm = re.search(r"(\d{3,4}\s*x\s*\d{3,4})", text)
        if rm:
            out["resolution"] = rm.group(1).replace(" ", "")
        hm = first_int([r"refresh rate[^0-9]{0,20}(\d{2,3})\s*Hz", r"(\d{2,3})\s*Hz"], text)
        if hm:
            out["refresh_hz"] = hm
        sm2 = re.search(r"(?:display size|screen size|size)[^0-9]{0,20}(\d{2}(?:\.\d)?)\s*(?:inch|\"|″)", text, re.I)
        if sm2:
            out["size_inch"] = float(sm2.group(1))
    return out


def recompute(item):
    missing = [f for f in fw.REQUIRED.get(item["category_target"], []) if f not in item["rigcheck_specs"]]
    if item["category_target"] == "cooler":
        need = "radiator_mm" if item["rigcheck_specs"].get("kind") == "aio" else "height_mm"
        if need not in item["rigcheck_specs"]:
            missing.append(need)
    item["missing_fields"] = missing
    return missing


def main():
    pool = json.loads((RAW / "full_pool.json").read_text(encoding="utf-8"))["products"]
    v3 = json.loads((RAW / "seed_catalog_v3.json").read_text(encoding="utf-8"))
    published_keys = {(p["category_target"], p["name"].lower()) for p in v3["products"]}

    todo = []
    for p in pool:
        if p["old_flag"] or cs.EXCLUDE_RE.search(p["name"]) or not cs.category_sane(p["category_target"], p["name"]):
            continue
        if (p["category_target"], p["name"].lower()) in published_keys:
            continue
        bo = best_offer(p)
        if bo:
            todo.append((p, bo))
    print(f"excluded to deep-fill: {len(todo)}", flush=True)

    added = []
    for idx, (p, bo) in enumerate(todo):
        cat = p["category_target"]
        specs, specs_source, text = {}, bo["url"], ""
        urls = [bo["url"]] + [o["url"] for o in sorted(p["offers"], key=lambda o: SITE_RANK.get(o["site"], 9)) if o["url"] != bo["url"]][:2]
        for u in urls:
            time.sleep(DELAY)
            try:
                s2, t2 = fetch_page(u)
            except Exception:  # noqa: BLE001
                continue
            if s2 and not specs:
                specs, specs_source, text = s2, u, t2
            if t2 and not text:
                text = t2
            if specs and text:
                break
        item = {
            "category_target": cat, "name": p["name"], "brand_guess": p["brand_guess"],
            "price_bdt": bo["price_bdt"], "source_site": bo["site"], "source_url": bo["url"],
            "offers_count": len(p["offers"]), "image_reference_url": bo.get("image_url"),
            "image_status": "needs_licensed_image", "image_keywords": f"{cat} {p['brand_guess']}".strip(),
            "description_draft": cs.draft_description(p["name"], specs),
            "specs_raw": specs, "specs_source_url": specs_source, "featured_v1": False,
            "rigcheck_specs": cs.map_specs(cat, p["name"], specs) if specs else {},
        }
        imp.improve(item)
        mined = mine(cat, p["name"], text or "")
        for k, v in mined.items():
            if k not in item["rigcheck_specs"]:
                item["rigcheck_specs"][k] = v
        for needle, fills, source in fw.FILLS:
            if needle.lower() in item["name"].lower():
                for k, v in fills.items():
                    if k not in item["rigcheck_specs"]:
                        item["rigcheck_specs"][k] = v
                item["web_fill_source"] = source
                break
        recompute(item)
        if not item["missing_fields"]:
            item["builder_eligible"] = cat in COMPONENTS
            added.append(item)
        if idx % 50 == 0:
            print(f"..{idx}/{len(todo)} added_so_far={len(added)}", flush=True)

    counters = Counter(s["category_target"] for s in v3["products"])
    for item in added:
        item["seller_slot"] = counters[item["category_target"]] % 4
        counters[item["category_target"]] += 1
    v3["products"] = sorted(v3["products"] + added, key=lambda s: (s["category_target"], s["name"].lower()))
    v3["count"] = len(v3["products"])
    v3["builder_eligible_count"] = sum(1 for s in v3["products"] if s.get("builder_eligible"))
    (RAW / "seed_catalog_v3.json").write_text(json.dumps(v3, indent=2, ensure_ascii=False), encoding="utf-8")

    remaining = [p for p, bo in todo if (p["category_target"], p["name"].lower()) not in {(a["category_target"], a["name"].lower()) for a in added}]
    miss_counter = Counter()
    # remaining missing detail is in per-item recompute during run; recount from added exclusion log not persisted -> summarize by category only
    lines = [
        "# RigBd — Seed catalog v3 (no-gap published set)",
        "",
        f"- **Published (complete specs, zero missing fields): {len(v3['products'])}**",
        f"- Deep-fill added in this pass: {len(added)}",
        f"- Still excluded incomplete: {len(remaining)}",
        "- Every published item has missing_fields=[] verified after: retailer detail tables -> deterministic rules -> web-verified fills -> full-text deep mining.",
        "- Images are reference URLs (demo mode); licensed assignment + Supabase upload is the pre-launch step.",
        "",
        "| Category | Published |",
        "|---|---|",
    ]
    for cat in sorted(set(s["category_target"] for s in v3["products"])):
        lines.append(f"| {cat} | {sum(1 for s in v3['products'] if s['category_target']==cat)} |")
    lines += ["", "## Still excluded sample", ""]
    for p in remaining[:30]:
        lines.append(f"- {p['category_target']}: {p['name'][:80]}")
    (ROOT / "research" / "SEED_CATALOG_V3.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"DONE deepfill added={len(added)} published_total={len(v3['products'])} remaining_excluded={len(remaining)}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
