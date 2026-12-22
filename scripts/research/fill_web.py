"""Apply web-verified factual fills to seed_catalog.json (third pass).

Each fill is keyed by a unique name substring and cites its source in
`web_fill_source`. Only missing fields are filled; nothing is invented.
Sources: Peladn/AFOX/Sparkle/Intel/AMD/ASUS/PowerColor official pages and
spec datasheets, DeepCool/Jonsbo/Redragon official or retailer spec text,
Tecware/Fantech official clearance specs, MSI/Gigabyte datasheets,
Lead Computer / PC House spec tables (checked 2026-12-22).
"""
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SEED = ROOT / "research" / "raw" / "seed_catalog.json"

FILLS = [
    # graphics-card
    ("Peladn Rx 580", {"tdp_w": 150, "length_mm": 226}, "Peladn official: TDP 150W, Size 226*113*44mm"),
    ("AFOX Radeon R7 350", {"chipset": "Radeon R7 350"}, "AFOX official: Graphics Engine AMD Radeon R7 350"),
    ("SPARKLE Intel Arc A750", {"length_mm": 281, "tdp_w": 225, "recommended_psu_w": 650}, "Sparkle datasheet 281x131x51, 650W+ PSU; Intel ARK TBP 225W"),
    ("ASUS Dual GeForce RTX 5060", {"length_mm": 228, "recommended_psu_w": 550, "tdp_w": 145}, "ASUS official techspec 228x123x50mm, 550W; RTX 5060 TGP 145W (PNY table in pool)"),
    ("PowerColor Reaper AMD Radeon RX 9050", {"tdp_w": 92}, "AMD official RX 9050 Typical Board Power 92W"),
    ("PowerColor Fighter AMD Radeon RX 7700 XT", {"tdp_w": 245}, "AMD official RX 7700 XT Typical Board Power 245W"),
    ("ASUS Prime Radeon RX 9070 XT", {"tdp_w": 304}, "AMD official RX 9070 XT Typical Board Power 304W"),
    ("PNY GeForce RTX 5060 Ti", {"vram_gb": 8}, "Nameplate 8GB (PNY RTX 5060 Ti 8GB)"),
    # cooler
    ("CK-11509", {"supported_sockets": ["LGA1200", "LGA1151", "LGA1150", "LGA1155"], "height_mm": 56}, "DeepCool official: Application Intel LGA1200/1151/1150/1155; Dimension 94.5x94.5x56mm"),
    ("ALTA 9", {"supported_sockets": ["LGA1200", "LGA1151", "LGA1150", "LGA1155", "LGA775"], "height_mm": 58.5}, "DeepCool official: Application Intel LGA1200/1151/1150/1155/775; Dimension 113x113x58.5mm"),
    ("TH-240", {"supported_sockets": ["LGA1700", "LGA1200", "LGA1151", "LGA1150", "LGA1155", "LGA1156", "LGA1851", "AM4", "AM5"]}, "EZ Gadgets TH-240 page: Intel LGA1200/115X/17XX/1851, AMD AM4/AM5"),
    ("TH-360", {"supported_sockets": ["LGA1700", "LGA1200", "LGA1151", "LGA1150", "LGA1155", "LGA1156", "LGA1851", "AM4", "AM5"]}, "EZ Gadgets TH-360 page: Platform support Intel LGA1200/115X/17XX/1851, AMD AM4/AM5"),
    ("CC-2177", {"supported_sockets": ["LGA2066", "LGA2011", "LGA1700", "LGA1200", "LGA1151", "LGA1150", "LGA1155", "LGA1156", "LGA1366", "AM5", "AM4"]}, "Vibe Gaming CC-2177 page: wide socket compatibility list"),
    ("CC-1014", {"supported_sockets": ["LGA1700", "LGA1200", "LGA1151", "LGA1150", "LGA1155", "LGA1156", "LGA1366", "AM5", "AM4"]}, "Vibe Gaming CC-1014 page: Intel LGA1700/1200/115X/1366, AMD AM5/AM4"),
    ("CCW-3011", {"supported_sockets": ["LGA1700", "LGA1200", "LGA2011", "LGA2066", "LGA1366", "LGA1151", "AM5", "AM4", "AM3", "AM2"], "tdp_rating_w": 350}, "Vibe Gaming CCW-3011 page: socket list + TDP 350W"),
    # case
    ("VT-P300", {"max_gpu_length_mm": 360, "max_cooler_height_mm": 150}, "Lead Computer spec table: Max GPU 360mm, Max CPU cooler 150mm"),
    ("VT-G650A", {"max_gpu_length_mm": 370, "max_cooler_height_mm": 140}, "PC House spec table: Max GPU 370mm, Max CPU cooler 140mm"),
    ("Fantech CG72", {"max_gpu_length_mm": 280, "max_cooler_height_mm": 165}, "Fantech official: 280mm VGA length, 165mm CPU height (StarTech lists 300/155 conflicting)"),
    ("Monarch Ice Cooler X5", {"supported_form_factors": ["mATX", "ITX"]}, "Nexus spec table: Motherboard Support ITX, M-ATX"),
    ("TECWARE FORGE M", {"max_gpu_length_mm": 315, "max_cooler_height_mm": 160}, "Tecware official: 315mm GPU, 160mm cooler (retailer lists 340mm GPU conflicting)"),
    # motherboard
    ("A520M PRO-VH", {"m2_slots": 1, "sata_ports": 4}, "MSI datasheet: 1x M.2 Gen3 x4, 4x SATA 6Gb/s"),
    ("A520M DS3H", {"m2_slots": 1, "sata_ports": 4}, "Gigabyte official spec: 1x M.2, 4x SATA 6Gb/s"),
    ("A320M-A Pro", {"sata_ports": 4}, "MSI datasheets (both variants): 4x SATA 6Gb/s; M.2 varies by variant, left flagged"),
    # round 2 (PNY brochure + retailer spec snippets, checked 2026-12-22)
    ("PNY GeForce RTX 5050", {"recommended_psu_w": 550}, "PNY RTX 5050 brochure: 550W or greater system power"),
    ("AOC N141", {"ram_gb": 8, "storage_gb": 512, "display_inch": 14.0}, "National Computer + Tech Diversity specs: 14in FHD, 8GB DDR5, 512GB SSD"),
]

REQUIRED = {
    "processor": ["socket", "tdp_w"], "motherboard": ["socket", "ram_type", "form_factor", "m2_slots", "sata_ports"],
    "ram": ["type", "capacity_gb", "speed_mhz"], "graphics-card": ["chipset", "vram_gb", "length_mm", "tdp_w", "recommended_psu_w"],
    "storage": ["kind", "capacity_gb", "interface"], "psu": ["wattage", "efficiency"],
    "case": ["supported_form_factors", "max_gpu_length_mm", "max_cooler_height_mm"],
    "cooler": ["kind", "supported_sockets"], "laptop": ["cpu_model", "ram_gb", "storage_gb", "display_inch"],
    "monitor": ["size_inch", "resolution", "refresh_hz"],
}


def main():
    data = json.loads(SEED.read_text(encoding="utf-8"))
    applied = 0
    for item in data["products"]:
        for needle, fills, source in FILLS:
            if needle.lower() in item["name"].lower():
                for k, v in fills.items():
                    if k not in item["rigcheck_specs"]:
                        item["rigcheck_specs"][k] = v
                        applied += 1
                item["web_fill_source"] = source
                break
        missing = [f for f in REQUIRED.get(item["category_target"], []) if f not in item["rigcheck_specs"]]
        if item["category_target"] == "cooler":
            need = "radiator_mm" if item["rigcheck_specs"].get("kind") == "aio" else "height_mm"
            if need not in item["rigcheck_specs"]:
                missing.append(need)
        item["missing_fields"] = missing
    SEED.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        "# RigBd — Seed curation summary (REVIEW ONLY)",
        "",
        f"- Selected: {len(data['products'])} products · Socket-matched CPU×Motherboard pairs in seed: {data.get('socket_matched_pairs')}",
        "- Descriptions are templated drafts (team edits before publish). Images: assign licensed Unsplash/Pexels per item (seed_catalog.json: image_keywords), upload to Supabase Storage bucket product-images.",
        "- Spec passes: (1) retailer detail tables, (2) deterministic model/chipset rules (scripts/research/improve_specs.py), (3) web-verified fills with per-item web_fill_source (scripts/research/fill_web.py). Remaining gaps stay flagged, never invented.",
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
    print(f"web fills applied={applied}")
    print("remaining_missing:", dict(remaining))
    print("complete:", sum(1 for p in data["products"] if not p["missing_fields"]), "/", len(data["products"]))


if __name__ == "__main__":
    main()
