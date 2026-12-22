"""Second-pass spec mapping over existing specs_raw + factual model rules.

Fills missing RigCheck fields where the value is deterministically implied by
model/chipset/name (e.g. Ryzen 5000=AM4, FHD=1920x1080) or present in fetched
spec tables under different key names (dimension triples for GPU length).
Anything still missing stays flagged for web verification / team fill.
"""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "research" / "raw"
SEED = RAW / "seed_catalog.json"

REQUIRED = {
    "processor": ["socket", "tdp_w"], "motherboard": ["socket", "ram_type", "form_factor", "m2_slots", "sata_ports"],
    "ram": ["type", "capacity_gb", "speed_mhz"], "graphics-card": ["chipset", "vram_gb", "length_mm", "tdp_w", "recommended_psu_w"],
    "storage": ["kind", "capacity_gb", "interface"], "psu": ["wattage", "efficiency"],
    "case": ["supported_form_factors", "max_gpu_length_mm", "max_cooler_height_mm"],
    "cooler": ["kind", "supported_sockets"], "laptop": ["cpu_model", "ram_gb", "storage_gb", "display_inch"],
    "monitor": ["size_inch", "resolution", "refresh_hz"],
}


def spec_val(specs, *subs):
    for k, v in specs.items():
        if any(s in k.lower() for s in subs):
            return v
    return None


def first_int(text):
    if not text:
        return None
    m = re.search(r"([\d,]+(?:\.\d+)?)", str(text).replace("\xa0", " "))
    return int(float(m.group(1).replace(",", ""))) if m else None


def improve(item):
    cat, name, specs = item["category_target"], item["name"], item.get("specs_raw") or {}
    out = dict(item.get("rigcheck_specs") or {})
    filled = []

    def put(k, v):
        if v is not None and k not in out:
            out[k] = v
            filled.append(k)

    blob = name + " " + " ".join(f"{k} {v}" for k, v in specs.items())

    if cat == "processor" and "socket" not in out:
        m = re.search(r"Ryzen\s*(?:[3579]\s*)?([1789]\d{3}|[1235]\d{3})", name, re.I)
        if m:
            put("socket", "AM5" if m.group(1)[0] in "789" else "AM4")
        else:
            mi = re.search(r"Core i[3579]\s*-?\s*(\d{4,5})", name, re.I)
            if mi:
                gen = int(mi.group(1)[:2]) if len(mi.group(1)) == 5 else int(mi.group(1)[:1] + "0")
                put("socket", "LGA1700" if gen >= 12 else ("LGA1200" if gen >= 10 else "LGA1151"))
    if cat == "processor" and "tdp_w" not in out:
        known = {"8600G": 65, "8700G": 65}
        for model, tdp in known.items():
            if model in name:
                put("tdp_w", tdp)
                break

    if cat == "motherboard":
        if "socket" not in out:
            if re.search(r"(B650|B850|X670|X870|A620)", name):
                put("socket", "AM5")
            elif re.search(r"(A320|A520|B450|B550|X470|X570)", name):
                put("socket", "AM4")
            elif re.search(r"(H610|B660|B760|Z690|Z790|H670)", name):
                put("socket", "LGA1700")
            elif re.search(r"(H410|H510|B460|Q570|Z490)", name):
                put("socket", "LGA1200")
        if "ram_type" not in out:
            if re.search(r"(B650|B850|X670|X870|A620)", name) or "DDR5" in name:
                put("ram_type", "DDR5")
            elif re.search(r"(A320|A520|B450|H410|Q570)", name) or "DDR4" in name:
                put("ram_type", "DDR4")

    if cat == "ram" and "capacity_gb" not in out:
        cap = spec_val(specs, "capacity", "size")
        v = first_int(cap) if cap else None
        if v:
            put("capacity_gb", v)

    if cat == "graphics-card":
        if "chipset" not in out:
            m = re.search(r"(Arc\s?A\d{3}|R\d{3}\s*\d{2,3})", name, re.I)
            if m:
                put("chipset", re.sub(r"\s+", " ", m.group(1).upper()))
        if "vram_gb" not in out:
            m = re.search(r"(\d+)\s*G\b", name, re.I)
            if m:
                put("vram_gb", int(m.group(1)))
        if "length_mm" not in out:
            for k, v in specs.items():
                if any(s in k.lower() for s in ("dimension", "length", "size")):
                    vals = [float(x) for x in re.findall(r"(\d{2,3}(?:\.\d+)?)", v)]
                    cand = [x for x in vals if 150 <= x <= 420]
                    if cand:
                        put("length_mm", int(round(cand[0])))
                        break
            if "length_mm" not in out:
                m = re.search(r"(\d{3}(?:\.\d+)?)\s*x\s*\d{2,3}(?:\.\d+)?\s*x", blob, re.I)
                if m and 150 <= float(m.group(1)) <= 420:
                    put("length_mm", int(float(m.group(1))))
        if "tdp_w" not in out:
            put("tdp_w", first_int(spec_val(specs, "tdp", "power consumption", "board power", "total graphics", "tgp", "graphics power")))
        if "recommended_psu_w" not in out:
            v = spec_val(specs, "recommended psu", "recommended power", "minimum psu", "system power", "recommended wattage")
            put("recommended_psu_w", first_int(v))
            if "recommended_psu_w" not in out:
                m = re.search(r"recommended[^0-9]{0,40}(\d{3,4})\s*W", blob, re.I)
                if m:
                    put("recommended_psu_w", int(m.group(1)))

    if cat == "storage" and "capacity_gb" not in out:
        cap = spec_val(specs, "capacity")
        if cap:
            m = re.search(r"(\d+(?:\.\d+)?)\s*(TB|GB)", cap, re.I)
            if m:
                put("capacity_gb", int(float(m.group(1)) * (1024 if m.group(2).upper() == "TB" else 1)))

    if cat == "psu" and "wattage" not in out:
        m = re.search(r"(\d{3,4})\s*W(?:att)?\b", name, re.I)
        if m:
            put("wattage", int(m.group(1)))

    if cat == "monitor" and "resolution" not in out:
        up = name.upper()
        if "FHD" in up or "FULL HD" in up or "1080" in up:
            put("resolution", "1920x1080")
        elif "QHD" in up or "1440" in up:
            put("resolution", "2560x1440")
        elif "4K" in up or "UHD" in up:
            put("resolution", "3840x2160")

    if cat == "cooler" and "supported_sockets" not in out:
        socks = sorted(set(re.findall(r"AM5|AM4|LGA\s?1851|LGA\s?1700|LGA\s?1200|LGA\s?115\d", blob, re.I)))
        if socks:
            put("supported_sockets", [s.upper().replace(" ", "") for s in socks])

    if cat == "motherboard":
        if "m2_slots" not in out:
            slots = [int(x) for x in re.findall(r"M\.2_(\d+)\s*slot", blob, re.I)]
            if slots:
                put("m2_slots", max(slots))
        if "sata_ports" not in out:
            v = first_int(spec_val(specs, "sata"))
            if v:
                put("sata_ports", v)

    if cat == "cooler" and out.get("kind") == "air" and "height_mm" not in out:
        dim = spec_val(specs, "dimension")
        if dim:
            nums = [float(x) for x in re.findall(r"(\d{2,3}(?:\.\d+)?)", dim)]
            cand = [x for x in nums if 30 <= x <= 200]
            if cand:
                put("height_mm", int(round(cand[-1])))

    if cat == "laptop":
        if "display_inch" not in out:
            dm = re.search(r"(\d{2}(?:\.\d)?)", spec_val(specs, "display size", "display") or "")
            if dm:
                put("display_inch", float(dm.group(1)))
        if "storage_gb" not in out:
            cap = spec_val(specs, "storage", "ssd size", "hard disk") or name
            cm = re.search(r"(\d+)\s*(GB|TB)\b", cap, re.I)
            if cm:
                put("storage_gb", int(float(cm.group(1)) * (1024 if cm.group(2).upper() == "TB" else 1)))

    item["rigcheck_specs"] = out
    missing = [f for f in REQUIRED.get(cat, []) if f not in out]
    if cat == "cooler":
        need = "radiator_mm" if out.get("kind") == "aio" else "height_mm"
        if need not in out and need not in missing:
            missing.append(need)
    item["missing_fields"] = missing
    return filled


def main():
    data = json.loads(SEED.read_text(encoding="utf-8"))
    total_filled = {}
    for item in data["products"]:
        for f in improve(item):
            total_filled[f] = total_filled.get(f, 0) + 1
    SEED.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        "# RigBd — Seed curation summary (REVIEW ONLY)",
        "",
        f"- Selected: {len(data['products'])} products · Socket-matched CPU×Motherboard pairs in seed: {data.get('socket_matched_pairs')}",
        "- Descriptions are templated drafts (team edits before publish). Images: assign licensed Unsplash/Pexels per item (seed_catalog.json: image_keywords), upload to Supabase Storage bucket product-images.",
        "- Spec values filled in pass 2: deterministic model/chipset rules + dimension parsing (see scripts/research/improve_specs.py); remaining gaps flagged per item.",
        "",
        "| Category | Count | With all required specs | Missing-field examples |",
        "|---|---|---|---|",
    ]
    for cat in sorted(set(p["category_target"] for p in data["products"])):
        items = [p for p in data["products"] if p["category_target"] == cat]
        complete = sum(1 for s in items if not s["missing_fields"])
        miss = Counter(f for s in items for f in s["missing_fields"])
        lines.append(f"| {cat} | {len(items)} | {complete} | {dict(miss)} |")
    lines += ["", "## Next steps", "", "1. Team reviews/rewrites descriptions in seed_catalog.json and fills remaining missing_fields from manufacturer specs.", "2. Assign one licensed image per product (Unsplash/Pexels), record attribution.", "3. Phase 0 scaffold: seed script converts seed_catalog.json + Storage uploads into DB rows (see blueprint)."]
    (ROOT / "research" / "SEED_CURATION.md").write_text("\n".join(lines), encoding="utf-8")

    remaining = Counter(f for p in data["products"] for f in p["missing_fields"])
    print("filled:", total_filled)
    print("remaining_missing:", dict(remaining))
    print("products_with_all_required:", sum(1 for p in data["products"] if not p["missing_fields"]), "/", len(data["products"]))


if __name__ == "__main__":
    main()
