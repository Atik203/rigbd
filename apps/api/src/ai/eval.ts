/**
 * Intent-extraction evaluation harness (`pnpm --filter @rigbd/api eval:ai`).
 * Runs the configured provider (mock by default) over evals/scenarios.json and
 * writes docs/ai-evaluation.md with per-scenario results + aggregate metrics.
 */
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";

import "../env";
import { getIntentProvider, mockExtractIntent } from "./provider";

interface Scenario {
  id: string;
  lang: string;
  text: string;
  expected: {
    budgetBdt: number | null;
    primaryUse: string | null;
    brands: string[];
    missingIncludes: string[];
  };
}

async function main(): Promise<void> {
  const root = resolve(process.cwd(), "../..");
  const scenarios = JSON.parse(
    readFileSync(resolve(process.cwd(), "evals/scenarios.json"), "utf8"),
  ) as Scenario[];
  const provider = getIntentProvider();
  console.log(`eval provider=${provider.name} model=${provider.model} scenarios=${scenarios.length}`);

  let budgetOk = 0;
  let budgetTotal = 0;
  let useOk = 0;
  let useTotal = 0;
  let brandOk = 0;
  let brandTotal = 0;
  let clarifyOk = 0;
  let clarifyTotal = 0;
  let bnBudgetOk = 0;
  let bnBudgetTotal = 0;
  const rows: string[] = [];

  for (const s of scenarios) {
    let intent = null as ReturnType<typeof mockExtractIntent> | null;
    let schemaOk = true;
    try {
      const r = await provider.extractIntent(s.text);
      intent = r.intent;
    } catch {
      schemaOk = false;
    }
    const exp = s.expected;
    const gotBudget = intent?.budgetBdt ?? null;
    const gotUse = intent?.primaryUse ?? null;
    const budgetPass = schemaOk && gotBudget === exp.budgetBdt;
    const usePass = exp.primaryUse === null || (schemaOk && gotUse === exp.primaryUse);
    const brandPass = schemaOk && exp.brands.every((b) => (intent?.brands ?? []).includes(b));
    const clarifyPass = exp.missingIncludes.every((f) => (intent?.missingFields ?? []).includes(f));
    if (exp.budgetBdt !== null) {
      budgetTotal++;
      if (budgetPass) budgetOk++;
      if (s.lang !== "en") {
        bnBudgetTotal++;
        if (budgetPass) bnBudgetOk++;
      }
    }
    if (exp.primaryUse !== null) {
      useTotal++;
      if (usePass) useOk++;
    }
    if (exp.brands.length) {
      brandTotal++;
      if (brandPass) brandOk++;
    }
    if (exp.missingIncludes.length) {
      clarifyTotal++;
      if (clarifyPass) clarifyOk++;
    }
    rows.push(
      `| ${s.id} | ${s.lang} | ${exp.budgetBdt ?? "—"} | ${gotBudget ?? "—"} | ${exp.primaryUse ?? "—"} | ${gotUse ?? "—"} | ${budgetPass ? "✓" : "✗"} | ${usePass ? "✓" : "✗"} | ${brandPass ? "✓" : "✗"} | ${clarifyPass ? "✓" : "✗"} |`,
    );
  }

  const pct = (n: number, d: number) => (d === 0 ? "—" : `${Math.round((n / d) * 100)}% (${n}/${d})`);
  const budgetAcc = budgetTotal ? budgetOk / budgetTotal : 1;
  const report = [
    "# RigBd — AI evaluation (intent extraction)",
    "",
    `Provider: \`${provider.name}\` · Model: \`${provider.model}\` · Scenarios: ${scenarios.length} (30: EN/BN/Banglish, vague, impossible-budget, injection)`,
    "",
    "| Metric | Result | Target |",
    "|---|---|---|",
    `| Budget extraction accuracy | ${pct(budgetOk, budgetTotal)} | ≥95% |`,
    `| Primary-use accuracy | ${pct(useOk, useTotal)} | ≥90% |`,
    `| Brand preference recall (scenarios with brands) | ${pct(brandOk, brandTotal)} | tracked |`,
    `| Clarification (missing-field) correctness | ${pct(clarifyOk, clarifyTotal)} | ≥90% |`,
    `| Bangla/Banglish budget accuracy | ${pct(bnBudgetOk, bnBudgetTotal)} | ≥90% |`,
    "",
    "Downstream guarantees (compatibility/budget/stock) are enforced by the deterministic builder + RigCheck unit tests, not by the LLM — see `apps/api/src/builds/rigcheck.test.ts`.",
    "",
    "| Scenario | Lang | Budget exp | Budget got | Use exp | Use got | B | U | Brand | Clarify |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
  writeFileSync(resolve(root, "docs/ai-evaluation.md"), report, "utf8");
  console.log(`budget=${pct(budgetOk, budgetTotal)} use=${pct(useOk, useTotal)} bn_budget=${pct(bnBudgetOk, bnBudgetTotal)}`);
  console.log("wrote docs/ai-evaluation.md");
  if (budgetAcc < 0.9) {
    console.error("budget accuracy below 90% gate");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
