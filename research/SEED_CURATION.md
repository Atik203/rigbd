# RigBd — Seed curation summary (REVIEW ONLY)

- Selected: 124 products · Socket-matched CPU×Motherboard pairs in seed: 9
- Descriptions are templated drafts (team edits before publish). Images: assign licensed Unsplash/Pexels per item (seed_catalog.json: image_keywords), upload to Supabase Storage bucket product-images.
- Spec passes: (1) retailer detail tables, (2) deterministic model/chipset rules (scripts/research/improve_specs.py), (3) web-verified fills with per-item web_fill_source (scripts/research/fill_web.py). Remaining gaps stay flagged, never invented.

| Category | Count | With all required specs | Missing-field examples |
|---|---|---|---|
| case | 10 | 9 | {'max_gpu_length_mm': 1, 'max_cooler_height_mm': 1} |
| cooler | 10 | 5 | {'supported_sockets': 2, 'height_mm': 4, 'radiator_mm': 1} |
| earbuds | 3 | 3 | {} |
| gamepad | 3 | 3 | {} |
| graphics-card | 10 | 8 | {'recommended_psu_w': 2, 'length_mm': 1, 'tdp_w': 1} |
| headset | 5 | 5 | {} |
| iem | 2 | 2 | {} |
| keyboard | 6 | 6 | {} |
| laptop | 6 | 1 | {'ram_gb': 1, 'storage_gb': 5, 'display_inch': 1} |
| microphone | 3 | 3 | {} |
| monitor | 8 | 8 | {} |
| motherboard | 10 | 6 | {'m2_slots': 3, 'sata_ports': 3, 'form_factor': 1} |
| mouse | 6 | 6 | {} |
| mousepad | 3 | 3 | {} |
| processor | 10 | 10 | {} |
| psu | 6 | 4 | {'efficiency': 2} |
| ram | 8 | 8 | {} |
| smartwatch | 3 | 3 | {} |
| speaker | 4 | 4 | {} |
| storage | 8 | 8 | {} |

## Next steps

1. Team reviews/rewrites descriptions in seed_catalog.json and fills remaining missing_fields from manufacturer specs.
2. Assign one licensed image per product (Unsplash/Pexels), record attribution.
3. Phase 0 scaffold: seed script converts seed_catalog.json + Storage uploads into DB rows (see blueprint).