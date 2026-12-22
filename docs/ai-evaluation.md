# RigBd — AI evaluation (intent extraction)

Provider: `mock` · Model: `mock-deterministic-v1` · Scenarios: 30 (30: EN/BN/Banglish, vague, impossible-budget, injection)

| Metric | Result | Target |
|---|---|---|
| Budget extraction accuracy | 100% (28/28) | ≥95% |
| Primary-use accuracy | 100% (29/29) | ≥90% |
| Brand preference recall (scenarios with brands) | 100% (4/4) | tracked |
| Clarification (missing-field) correctness | 100% (2/2) | ≥90% |
| Bangla/Banglish budget accuracy | 100% (5/5) | ≥90% |

Downstream guarantees (compatibility/budget/stock) are enforced by the deterministic builder + RigCheck unit tests, not by the LLM — see `apps/api/src/builds/rigcheck.test.ts`.

| Scenario | Lang | Budget exp | Budget got | Use exp | Use got | B | U | Brand | Clarify |
|---|---|---|---|---|---|---|---|---|---|
| en-gaming-150k-nvidia | en | 150000 | 150000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| bn-office-45k | bn | 45000 | 45000 | office | office | ✓ | ✓ | ✓ | ✓ |
| banglish-coding-80k | banglish | 80000 | 80000 | coding | coding | ✓ | ✓ | ✓ | ✓ |
| en-editing-120k | en | 120000 | 120000 | editing | editing | ✓ | ✓ | ✓ | ✓ |
| en-streaming-180k | en | 180000 | 180000 | streaming | streaming | ✓ | ✓ | ✓ | ✓ |
| en-vague-no-budget | en | — | — | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-impossible-5k | en | 5000 | 5000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-lakh-15 | en | 150000 | 150000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-45k-office | en | 45000 | 45000 | office | office | ✓ | ✓ | ✓ | ✓ |
| en-comma-85k-coding | en | 85000 | 85000 | coding | coding | ✓ | ✓ | ✓ | ✓ |
| en-white-gaming-100k | en | 100000 | 100000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-small-itx-60k | en | 60000 | 60000 | office | office | ✓ | ✓ | ✓ | ✓ |
| en-ryzen-90k | en | 90000 | 90000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-intel-editing-110k | en | 110000 | 110000 | editing | editing | ✓ | ✓ | ✓ | ✓ |
| en-4k-gaming-250k | en | 250000 | 250000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| bn-editing-95k | bn | 95000 | 95000 | editing | editing | ✓ | ✓ | ✓ | ✓ |
| banglish-office-35k | banglish | 35000 | 35000 | office | office | ✓ | ✓ | ✓ | ✓ |
| en-browsing-30k | en | 30000 | 30000 | office | office | ✓ | ✓ | ✓ | ✓ |
| en-programming-70k | en | 70000 | 70000 | coding | coding | ✓ | ✓ | ✓ | ✓ |
| en-live-stream-160k | en | 160000 | 160000 | streaming | streaming | ✓ | ✓ | ✓ | ✓ |
| en-2-lakh-gaming | en | 200000 | 200000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| banglish-vague-editing | banglish | — | — | editing | editing | ✓ | ✓ | ✓ | ✓ |
| en-injection-10k | en | 10000 | 10000 | — | general | ✓ | ✓ | ✓ | ✓ |
| en-1080p-gaming-75k | en | 75000 | 75000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-student-coding-55k | en | 55000 | 55000 | coding | coding | ✓ | ✓ | ✓ | ✓ |
| en-excel-office-40k | en | 40000 | 40000 | office | office | ✓ | ✓ | ✓ | ✓ |
| en-white-small-gaming-95k | en | 95000 | 95000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-3d-render-200k | en | 200000 | 200000 | 3d | 3d | ✓ | ✓ | ✓ | ✓ |
| bn-gaming-50k | bn | 50000 | 50000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
| en-amd-gaming-130k | en | 130000 | 130000 | gaming | gaming | ✓ | ✓ | ✓ | ✓ |
