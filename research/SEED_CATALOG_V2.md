# RigBd — Seed catalog v2 summary (REVIEW ONLY)

- Published-catalog picks: 1006 · Builder-eligible (complete RigCheck specs): 193
- v1 featured 124 force-included. Detail specs fetched for builder-core subset; remaining component SKUs mapped by model rules only (missing flagged). Web-verified fills applied (per-item web_fill_source).
- Images are reference URLs (demo hotlink mode); licensed assignment + Supabase upload is a pre-launch task.

| Category | Count | Builder-eligible | Top missing fields |
|---|---|---|---|
| processor | 60 | 37 | {'tdp_w': 18, 'socket': 8} |
| motherboard | 60 | 21 | {'m2_slots': 36, 'sata_ports': 36, 'form_factor': 21} |
| ram | 55 | 54 | {'speed_mhz': 1} |
| graphics-card | 60 | 8 | {'tdp_w': 49, 'recommended_psu_w': 45, 'length_mm': 44} |
| storage | 55 | 48 | {'kind': 6, 'interface': 6, 'capacity_gb': 1} |
| psu | 50 | 10 | {'efficiency': 40, 'wattage': 3} |
| case | 60 | 10 | {'max_gpu_length_mm': 50, 'max_cooler_height_mm': 50, 'supported_form_factors': 3} |
| cooler | 60 | 5 | {'supported_sockets': 52, 'height_mm': 50, 'radiator_mm': 3} |
| laptop | 70 | 0 | {'storage_gb': 46, 'ram_gb': 44, 'display_inch': 15} |
| monitor | 90 | 0 | {'resolution': 21, 'size_inch': 17, 'refresh_hz': 16} |
| keyboard | 80 | 0 | {} |
| mouse | 80 | 0 | {} |
| headset | 60 | 0 | {} |
| speaker | 35 | 0 | {} |
| earbuds | 35 | 0 | {} |
| gamepad | 35 | 0 | {} |
| microphone | 20 | 0 | {} |
| mousepad | 20 | 0 | {} |
| smartwatch | 10 | 0 | {} |
| iem | 11 | 0 | {} |

## Next steps

1. Team reviews seed_catalog_v2.json: rewrite descriptions (featured first), complete builder-core specs, assign licensed images.
2. Phase 0 scaffold + seed script imports this file (seller_slot maps to 4 demo shops).