#!/usr/bin/env python3
"""Curate the demo seed catalog from research/raw/full_pool.json.

Selects current-gen SKUs across price tiers per category (recency-scored by
source image upload date, cross-site offer count as validation), fetches
detail-page spec tables for component/laptop/monitor picks, maps RigCheck
fields best-effort (missing fields flagged, never invented), and writes
research/raw/seed_catalog.json + research/SEED_CURATION.md.

Descriptions are templated DRAFTS from factual specs (team must edit);
images are NOT copied: image_reference_url is for visual matching only,
published images must be licensed (Unsplash/Pexels) in Supabase Storage.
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
spec = importlib.util.spec_from_file_location("curate_helpers", ROOT / "scripts" / "research" / "collect_full.py")
cf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cf)

DELAY = 1.5
TARGETS = {
    "processor": 10, "motherboard": 10, "ram": 8, "graphics-card": 10,
    "storage": 8, "psu": 6, "case": 10, "cooler": 10,
    "laptop": 6, "monitor": 8, "keyboard": 6, "mouse": 6, "headset": 5,
    "speaker": 4, "earbuds": 3, "gamepad": 3, "microphone": 3, "mousepad": 3,
    "smartwatch": 3, "iem": 2,
}
DETAIL_CATS = {"processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler", "laptop", "monitor"}
EXCLUDE_RE = re.compile(r"rebox|discontinued|refurbished|\bused\b|oem|tray", re.I)

session = requests.Session()
session.headers.update({"User-Agent": "RigBdResearch/0.1 (academic demo collector; respectful rate-limited)"})


def recency(offer):
    m = re.search(r"/(20\d{2})/(\d{2})/", offer.get("image_url") or "")
    return int(m.group(1)) * 12 + int(m.group(2)) if m else 0


def best_offer(p):
    priced = [o for o in p["offers"] if o.get("price_bdt")]
    if not priced:
        return None
    return min(priced, key=lambda o: o["price_bdt"])


def category_sane(cat, name):
    low = name.lower()
    if cat == "cooler":
        return bool(re.search(r"cooler|liquid|aio|\bfan\b", low)) and not re.search(r"\bcasing\b|mid[- ]tower|desktop gaming case", low)
    if cat == "laptop":
        return not re.search(r"cooling pad|laptop stand|laptop bag|sleeve|\bdock\b", low)
    if cat == "speaker":
        return not re.search(r"laptop stand|earbud|charger", low)
    if cat == "storage":
        return "enterprise" not in low
    return True


def select_category(products, cat, quota):
    elig = []
    for p in products:
        if p["category_target"] != cat or p["old_flag"]:
            continue
        if EXCLUDE_RE.search(p["name"]) or not category_sane(cat, p["name"]):
            continue
        bo = best_offer(p)
        if not bo:
            continue
        elig.append((p, bo))
    if not elig:
        return []
    elig.sort(key=lambda x: x[1]["price_bdt"])
    n = len(elig)
    tiers = [elig[: n // 3 or 1], elig[n // 3: 2 * n // 3 or 1], elig[2 * n // 3:]]
    picked, brand_count = [], Counter()
    per_tier = [quota // 3, quota // 3, quota - 2 * (quota // 3)]
    for tier_items, q in zip(tiers, per_tier):
        ranked = sorted(tier_items, key=lambda x: (-max(recency(o) for o in x[0]["offers"]), -len(x[0]["offers"]), x[1]["price_bdt"]))
        taken = 0
        for p, bo in ranked:
            if taken >= q:
                break
            if brand_count[p["brand_guess"]] >= 3 and taken < q:
                continue
            picked.append((p, bo))
            brand_count[p["brand_guess"]] += 1
            taken += 1
        # second pass ignoring brand cap if tier underfilled
        if taken < q:
            for p, bo in ranked:
                if taken >= q:
                    break
                if (p, bo) not in picked:
                    picked.append((p, bo))
                    taken += 1
    return picked


def fetch_specs(url):
    try:
        r = session.get(url, timeout=30)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "lxml")
    except Exception as e:  # noqa: BLE001
        return {}, f"{type(e).__name__}: {e}"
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
    return specs, None


def spec_val(specs, *subs):
    for k, v in specs.items():
        if any(s in k.lower() for s in subs):
            return v
    return None


def first_int(text):
    if not text:
        return None
    m = re.search(r"([\d,]+(?:\.\d+)?)", str(text).replace("\xa0", " "))
    if not m:
        return None
    try:
        return int(float(m.group(1).replace(",", "")))
    except ValueError:
        return None


def find_socket(text):
    if not text:
        return None
    m = re.search(r"(AM5|AM4|sTR5|sTR4|LGA\s?1851|LGA\s?1700|LGA\s?1200|LGA\s?115\d|LGA\s?2066)", str(text), re.I)
    if not m:
        return None
    return m.group(1).upper().replace(" ", "")


def map_specs(cat, name, specs):
    blob = name + " " + " ".join(f"{k} {v}" for k, v in specs.items())
    out = {}
    if cat == "processor":
        out["socket"] = find_socket(spec_val(specs, "socket") or name) or find_socket(blob)
        out["tdp_w"] = first_int(spec_val(specs, "tdp"))
        out["cores"] = first_int(spec_val(specs, "core") or spec_val(specs, "cores"))
        out["threads"] = first_int(spec_val(specs, "thread"))
        out["includes_cooler"] = bool(re.search(r"cooler.*(included|in the box)", blob, re.I))
    elif cat == "motherboard":
        out["socket"] = find_socket(spec_val(specs, "supported cpu", "socket", "cpu socket") or name) or find_socket(blob)
        m = re.search(r"\b(DDR5|DDR4)\b", blob, re.I)
        out["ram_type"] = m.group(1).upper() if m else None
        ff = spec_val(specs, "form factor") or name
        out["form_factor"] = ("ITX" if re.search(r"mini[-\s]?itx", ff, re.I) else
                             "mATX" if re.search(r"m[-\s]?atx|micro[-\s]?atx", ff, re.I) else
                             "E-ATX" if re.search(r"e[-\s]?atx", ff, re.I) else
                             "ATX" if re.search(r"\batx\b", ff, re.I) else None)
        m2 = re.search(r"(\d+)\s*x\s*M\.2", blob, re.I)
        out["m2_slots"] = int(m2.group(1)) if m2 else None
        sata = re.search(r"(\d+)\s*x\s*SATA", blob, re.I)
        out["sata_ports"] = int(sata.group(1)) if sata else None
        out["wifi"] = bool(re.search(r"wi-?fi|wlan|wireless", blob, re.I))
    elif cat == "ram":
        m = re.search(r"\b(DDR5|DDR4|DDR3)\b", blob, re.I)
        out["type"] = m.group(1).upper() if m else None
        kit = re.search(r"\((\d+)\s*x\s*(\d+)\s*GB", name, re.I)
        if kit:
            out["modules"] = int(kit.group(1))
            out["capacity_gb"] = int(kit.group(1)) * int(kit.group(2))
        else:
            cm = re.search(r"(\d+)\s*GB", name, re.I)
            out["capacity_gb"] = int(cm.group(1)) if cm else None
            out["modules"] = 1
        sm = re.search(r"(\d{4,5})\s*(?:MHz|MT/s)", blob, re.I)
        out["speed_mhz"] = int(sm.group(1)) if sm else None
    elif cat == "graphics-card":
        cm = re.search(r"(RTX\s?\d{3,4}(?:\s?TI)?|RX\s?\d{3,4}(?:\s?XT)?|GTX\s?\d{3,4}|GT\s?\d{3,4})", name, re.I)
        out["chipset"] = re.sub(r"\s+", " ", cm.group(1).upper()) if cm else None
        vm = re.search(r"(\d+)\s*GB\s*(?:GDDR|DDR)", name, re.I) or re.search(r"Memory Size[^0-9]*(\d+)\s*GB", blob, re.I)
        out["vram_gb"] = int(vm.group(1)) if vm else None
        lm = re.search(r"length[^0-9]*(\d{2,3})\s*mm", blob, re.I) or re.search(r"card dimension[^0-9]*(\d{2,3})", blob, re.I)
        out["length_mm"] = int(lm.group(1)) if lm else None
        out["tdp_w"] = first_int(spec_val(specs, "tdp", "power consumption", "graphics power"))
        out["recommended_psu_w"] = first_int(spec_val(specs, "recommended psu", "recommended power", "minimum psu", "system power"))
    elif cat == "storage":
        up = blob.upper()
        out["kind"] = "nvme_ssd" if "NVME" in up else ("hdd" if re.search(r"\bHDD\b|HARD DISK", up) else ("sata_ssd" if "SSD" in up else None))
        cm = re.search(r"(\d+(?:\.\d+)?)\s*(TB|GB)\b", name, re.I)
        out["capacity_gb"] = int(float(cm.group(1)) * (1024 if cm.group(2).upper() == "TB" else 1)) if cm else None
        out["interface"] = "M.2 NVMe" if out["kind"] == "nvme_ssd" else ("SATA" if out["kind"] else None)
        out["form_factor"] = "M.2" if "M.2" in up else ("2.5" if "2.5" in up else ("3.5" if "3.5" in up else None))
    elif cat == "psu":
        wm = re.search(r"(\d{3,4})\s*W\b", name)
        out["wattage"] = int(wm.group(1)) if wm else first_int(spec_val(specs, "wattage", "power"))
        em = re.search(r"(Titanium|Platinum|Gold|Silver|Bronze)", blob, re.I)
        out["efficiency"] = f"80+ {em.group(1).title()}" if em else None
        out["modular"] = bool(re.search(r"full\s*modular|semi[-\s]?modular|modular", name, re.I)) and "non-modular" not in name.lower()
        out["form_factor"] = "SFX" if "SFX" in name.upper() else "ATX"
    elif cat == "case":
        blob_l = blob.lower()
        forms = []
        for label, pat in [("E-ATX", r"e-?atx"), ("ATX", r"\batx\b"), ("mATX", r"m-?atx|micro-?atx"), ("ITX", r"mini-?itx|\bitx\b")]:
            if re.search(pat, blob, re.I):
                forms.append(label)
        out["supported_form_factors"] = forms or None
        lm = re.search(r"(?:gpu|graphics card)[^0-9]{0,40}(\d{3})\s*mm", blob, re.I) or re.search(r"max(?:imum)?[^0-9]{0,30}(\d{3})\s*mm", blob, re.I)
        out["max_gpu_length_mm"] = int(lm.group(1)) if lm else None
        cm = re.search(r"(?:cpu cooler|cooler)[^0-9]{0,40}(\d{3})\s*mm", blob, re.I)
        out["max_cooler_height_mm"] = int(cm.group(1)) if cm else None
        rad = sorted(set(re.findall(r"\b(120|240|280|360|420)\s*mm", blob, re.I)))
        out["radiator_support"] = [int(x) for x in rad] or None
        cm2 = re.search(r"\b(Black|White)\b", name, re.I)
        out["color"] = cm2.group(1).title() if cm2 else None
    elif cat == "cooler":
        out["kind"] = "aio" if re.search(r"liquid|aio|water cooler", blob, re.I) else "air"
        socks = sorted(set(re.findall(r"AM5|AM4|LGA\s?1851|LGA\s?1700|LGA\s?1200|LGA\s?115\d", blob, re.I)))
        out["supported_sockets"] = [s.upper().replace(" ", "") for s in socks] or None
        if out["kind"] == "air":
            hm = re.search(r"height[^0-9]*(\d{2,3})\s*mm", blob, re.I)
            out["height_mm"] = int(hm.group(1)) if hm else None
        else:
            rm = re.search(r"\b(240|280|360|420)\b", name)
            out["radiator_mm"] = int(rm.group(1)) if rm else None
        out["tdp_rating_w"] = first_int(spec_val(specs, "tdp rating", "rated power"))
    elif cat == "laptop":
        out["cpu_model"] = (spec_val(specs, "processor", "cpu") or name)[:80]
        rm = re.search(r"(\d+)\s*GB\s*(?:RAM|DDR)", blob, re.I) or re.search(r"(?:RAM|DDR)[^0-9]*(\d+)\s*GB", blob, re.I)
        out["ram_gb"] = int(rm.group(1)) if rm else None
        sm = re.search(r"(\d+)\s*(GB|TB)\s*(?:SSD|NVMe)", blob, re.I)
        out["storage_gb"] = int(float(sm.group(1)) * (1024 if sm.group(2).upper() == "TB" else 1)) if sm else None
        dm = re.search(r"(\d{2}(?:\.\d)?)\s*(?:inch|\"|″)", name, re.I)
        out["display_inch"] = float(dm.group(1)) if dm else None
    elif cat == "monitor":
        dm = re.search(r"(\d{2}(?:\.\d)?)\s*(?:inch|\"|″)", name, re.I) or re.search(r"Display Size[^0-9]*(\d{2}(?:\.\d)?)", blob, re.I)
        out["size_inch"] = float(dm.group(1)) if dm else None
        rm = re.search(r"(\d{3,4}\s*x\s*\d{3,4})", spec_val(specs, "resolution", "max resolution") or blob)
        out["resolution"] = rm.group(1).replace(" ", "") if rm else None
        hm = re.search(r"(\d{2,3})\s*Hz", blob, re.I)
        out["refresh_hz"] = int(hm.group(1)) if hm else None
    return {k: v for k, v in out.items() if v is not None and v != []}


REQUIRED = {
    "processor": ["socket", "tdp_w"], "motherboard": ["socket", "ram_type", "form_factor", "m2_slots", "sata_ports"],
    "ram": ["type", "capacity_gb", "speed_mhz"], "graphics-card": ["chipset", "vram_gb", "length_mm", "tdp_w", "recommended_psu_w"],
    "storage": ["kind", "capacity_gb", "interface"], "psu": ["wattage", "efficiency"],
    "case": ["supported_form_factors", "max_gpu_length_mm", "max_cooler_height_mm"],
    "cooler": ["kind", "supported_sockets"], "laptop": ["cpu_model", "ram_gb", "storage_gb", "display_inch"],
    "monitor": ["size_inch", "resolution", "refresh_hz"],
}


def draft_description(name, specs):
    bits = []
    for k in ("Brand", "Chipset", "Type", "Socket", "Form Factor", "Capacity", "Wattage", "Display Size", "Resolution"):
        v = spec_val(specs, k.lower())
        if v:
            bits.append(f"{k}: {v}")
    fact = "; ".join(bits[:4])
    return (f"Demo listing draft (team to edit): {name}" + (f". Key facts: {fact}." if fact else ".") +
            " Demo price and stock are illustrative; verify current specs before purchase.")


def main():
    pool = json.loads((RAW / "full_pool.json").read_text(encoding="utf-8"))
    products = pool["products"]
    selected = []
    for cat, quota in TARGETS.items():
        picks = select_category(products, cat, quota)
        print(f"{cat}: selected {len(picks)}/{quota}", flush=True)
        for p, bo in picks:
            selected.append((p, bo))

    seed = []
    for p, bo in selected:
        cat = p["category_target"]
        specs, err = {}, None
        specs_source = bo["url"]
        if cat in DETAIL_CATS:
            time.sleep(DELAY)
            specs, err = fetch_specs(bo["url"])
            if not specs:
                site_rank = {"startech": 0, "ryans": 1, "techland": 2, "ezgadgets": 3, "techdiversity": 4, "vibe": 5, "gadgetnova": 6}
                for alt in sorted(p["offers"], key=lambda o: site_rank.get(o["site"], 9)):
                    if alt["url"] == bo["url"]:
                        continue
                    time.sleep(DELAY)
                    alt_specs, alt_err = fetch_specs(alt["url"])
                    if alt_specs:
                        specs, err, specs_source = alt_specs, None, alt["url"]
                        break
        mapped = map_specs(cat, p["name"], specs) if specs else map_specs(cat, p["name"], {})
        missing = [f for f in REQUIRED.get(cat, []) if f not in mapped]
        if cat == "cooler":
            need = "radiator_mm" if mapped.get("kind") == "aio" else "height_mm"
            if need not in mapped:
                missing.append(need)
        seed.append({
            "category_target": cat,
            "name": p["name"],
            "brand_guess": p["brand_guess"],
            "price_bdt": bo["price_bdt"],
            "source_site": bo["site"],
            "source_url": bo["url"],
            "offers_count": len(p["offers"]),
            "image_reference_url": bo.get("image_url"),
            "image_status": "needs_licensed_image",
            "image_keywords": f"{cat} {p['brand_guess']}".strip(),
            "description_draft": draft_description(p["name"], specs),
            "specs_raw": specs,
            "specs_fetch_error": err,
            "specs_source_url": specs_source,
            "rigcheck_specs": mapped,
            "missing_fields": missing,
        })
        print(f"  {cat}: {p['name'][:60]} | specs={len(specs)} missing={missing}", flush=True)

    # compatibility smoke counts on selected components
    procs = [s for s in seed if s["category_target"] == "processor"]
    mobs = [s for s in seed if s["category_target"] == "motherboard"]
    socket_pairs = sum(1 for pr in procs for mb in mobs
                       if pr["rigcheck_specs"].get("socket") and pr["rigcheck_specs"]["socket"] == mb["rigcheck_specs"].get("socket"))
    out = {
        "generated_at": "2026-12-22",
        "note": "Curated demo seed shortlist. Descriptions are drafts; images must be licensed and uploaded to Supabase Storage before publishing. Prices/stock illustrative.",
        "count": len(seed),
        "socket_matched_pairs": socket_pairs,
        "products": seed,
    }
    (RAW / "seed_catalog.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        "# RigBd — Seed curation summary (REVIEW ONLY)",
        "",
        f"- Selected: {len(seed)} products · Socket-matched CPU×Motherboard pairs in seed: {socket_pairs}",
        "- Descriptions are templated drafts (team edits before publish). Images: assign licensed Unsplash/Pexels per item (seed_catalog.json: image_keywords), upload to Supabase Storage bucket product-images.",
        "",
        "| Category | Count | With all required specs | Missing-field examples |",
        "|---|---|---|---|",
    ]
    for cat in TARGETS:
        items = [s for s in seed if s["category_target"] == cat]
        complete = sum(1 for s in items if not s["missing_fields"])
        miss_counter = Counter(f for s in items for f in s["missing_fields"])
        lines.append(f"| {cat} | {len(items)} | {complete} | {dict(miss_counter)} |")
    lines += ["", "## Next steps", "", "1. Team reviews/rewrites descriptions in seed_catalog.json and fills missing_fields from detail pages/manufacturer specs.", "2. Assign one licensed image per product (Unsplash/Pexels), record attribution.", "3. Phase 0 scaffold: seed script converts seed_catalog.json + Storage uploads into DB rows (see blueprint)."]
    (ROOT / "research" / "SEED_CURATION.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"DONE seed={len(seed)} socket_pairs={socket_pairs}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
