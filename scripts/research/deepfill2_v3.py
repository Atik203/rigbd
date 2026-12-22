"""Deep-fill round 2 for remaining v3-excluded SKUs.

Key fix vs round 1: spec-table row cap raised 40 -> 120 (StarTech storage /
power / clearance rows sit late in long tables), plus direct spec-key mining
(dimension/length/power/socket/storage keys) before free-text mining.
Publishes only zero-missing items; appends to seed_catalog_v3.json.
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
SITE_RANK = {"startech": 0, "ryans": 1, "techland": 2, "ezgadgets": 3, "techdiversity": 4, "vibe": 5, "gadgetnova": 6}


def load_mod(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


cs = load_mod("curate_seed", ROOT / "scripts" / "research" / "curate_seed.py")
imp = load_mod("improve_specs", ROOT / "scripts" / "research" / "improve_specs.py")
fw = load_mod("fill_web", ROOT / "scripts" / "research" / "fill_web.py")
df = load_mod("deepfill_v3", ROOT / "scripts" / "research" / "deepfill_v3.py")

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
        if len(specs) >= 120:
            break
    text = " ".join(soup.get_text(" ", strip=True).split())
    return specs, text


def spec_first_int(specs, *subs):
    for k, v in specs.items():
        if any(s in k.lower() for s in subs):
            m = re.search(r"([\d,]+(?:\.\d+)?)", v.replace(",", ""))
            if m:
                return int(float(m.group(1)))
    return None


def mine_spec_keys(cat, specs, text):
    """Extra mining from spec-table keys (missed by round-1 map patterns)."""
    out = {}
    blob = " ".join(f"{k} {v}" for k, v in specs.items())
    if cat in ("graphics-card", "case"):
        for k, v in specs.items():
            kl = k.lower()
            nums = [float(x) for x in re.findall(r"(\d{2,3}(?:\.\d+)?)", v)]
            if cat == "graphics-card" and ("dimension" in kl or "length" in kl):
                cand = [x for x in nums if 150 <= x <= 420] or [x * 10 for x in nums if 15 <= x <= 42]
                if cand:
                    out["length_mm"] = int(round(cand[0]))
                    break
            if cat == "case" and "gpu" in kl and "length" in kl:
                cand = [x for x in nums if 100 <= x <= 450]
                if cand:
                    out["max_gpu_length_mm"] = int(round(cand[0]))
                    break
        if cat == "case":
            v = spec_first_int(specs, "cooler height", "cpu cooler height", "max cpu height")
            if v:
                out["max_cooler_height_mm"] = v
            v = spec_first_int(specs, "gpu length", "graphics card length", "max gpu")
            if v and "max_gpu_length_mm" not in out:
                out["max_gpu_length_mm"] = v
    if cat == "graphics-card":
        tdp = spec_first_int(specs, "tdp", "power consumption", "board power", "total graphics", "tgp", "graphics power")
        if tdp:
            out["tdp_w"] = tdp
        psu = spec_first_int(specs, "recommended psu", "recommended power", "minimum psu", "system power", "power supply required", "minimum power")
        if psu:
            out["recommended_psu_w"] = psu
    if cat == "cooler":
        socks = df.socket_list(blob)
        if socks:
            out["supported_sockets"] = socks
        dim = next((v for k, v in specs.items() if "dimension" in k.lower()), None)
        if dim:
            nums = [float(x) for x in re.findall(r"(\d{2,3}(?:\.\d+)?)", dim)]
            cand = [x for x in nums if 30 <= x <= 200]
            if cand:
                out["height_mm"] = int(round(cand[-1]))
    if cat == "motherboard":
        m2 = spec_first_int(specs, "m.2")
        # spec_first_int grabs first number in value; prefer explicit count patterns
        m = re.search(r"(\d+)\s*x\s*M\.2", blob, re.I)
        if m:
            out["m2_slots"] = int(m.group(1))
        elif m2 and "slot" in blob.lower():
            out["m2_slots"] = m2
        sata = re.search(r"(\d+)\s*x\s*SATA", blob, re.I)
        if sata:
            out["sata_ports"] = int(sata.group(1))
    if cat == "laptop":
        rm = spec_first_int(specs, "ram", "memory size", "memory capacity")
        if rm:
            out["ram_gb"] = rm
        cap = next((v for k, v in specs.items() if any(s in k.lower() for s in ("storage", "ssd", "hard disk"))), "")
        m = re.search(r"(\d+(?:\.\d+)?)\s*(TB|GB)", cap or "", re.I)
        if m:
            out["storage_gb"] = int(float(m.group(1)) * (1024 if m.group(2).upper() == "TB" else 1))
        dm = re.search(r"(\d{2}(?:\.\d)?)\s*(?:inch|\"|″)", spec_val_text(specs, "display size", "display") or "")
        if dm:
            out["display_inch"] = float(dm.group(1))
    if cat == "monitor":
        res = next((v for k, v in specs.items() if "resolution" in k.lower()), "")
        m = re.search(r"(\d{3,4}\s*x\s*\d{3,4})", res or "")
        if m:
            out["resolution"] = m.group(1).replace(" ", "")
        hz = spec_first_int(specs, "refresh rate", "refresh")
        if hz:
            out["refresh_hz"] = hz
    return out


def spec_val_text(specs, *subs):
    for k, v in specs.items():
        if any(s in k.lower() for s in subs):
            return v
    return None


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
    print(f"round2 todo: {len(todo)}", flush=True)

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
                specs, specs_source = s2, u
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
        for mined in (df.mine(cat, p["name"], text or ""), mine_spec_keys(cat, specs, text or "")):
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
        df.recompute(item)
        if not item["missing_fields"]:
            item["builder_eligible"] = cat in df.COMPONENTS if hasattr(df, "COMPONENTS") else cat in {"processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"}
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

    added_keys = {(a["category_target"], a["name"].lower()) for a in added}
    remaining = [p for p, bo in todo if (p["category_target"], p["name"].lower()) not in added_keys]
    lines = [
        "# RigBd — Seed catalog v3 (no-gap published set)",
        "",
        f"- Eligible pool products considered: {len(v3['products']) + len(remaining)}",
        f"- **Published (complete specs, zero missing fields): {len(v3['products'])}**",
        f"- Deep-fill rounds converted: {len(v3['products']) - 1470} of 724 previously excluded",
        f"- Still excluded incomplete: {len(remaining)}",
        "- Every published item has missing_fields=[] verified after: retailer detail tables (120-row cap) -> deterministic rules -> web-verified fills -> full-text deep mining.",
        "- Images are reference URLs (demo mode); licensed assignment + Supabase upload is the pre-launch step.",
        "",
        "| Category | Published | Still excluded |",
        "|---|---|---|",
    ]
    for cat in sorted(set(p["category_target"] for p in pool)):
        pub = sum(1 for s in v3["products"] if s["category_target"] == cat)
        exc = sum(1 for p in remaining if p["category_target"] == cat)
        if pub or exc:
            lines.append(f"| {cat} | {pub} | {exc} |")
    lines += ["", "## Still excluded sample", ""]
    for p in remaining[:30]:
        lines.append(f"- {p['category_target']}: {p['name'][:80]}")
    (ROOT / "research" / "SEED_CATALOG_V3.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"DONE round2 added={len(added)} published_total={len(v3['products'])} remaining={len(remaining)}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
