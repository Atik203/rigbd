/**
 * Intent-extraction evaluation harness (`pnpm --filter @rigbd/api eval:ai`).
 * Runs the configured provider over evals/scenarios.json and writes
 * docs/ai-evaluation.md (or the path passed with `--out`) with per-scenario
 * results, aggregate metrics, latency/token telemetry, brand precision/recall/F1
 * and an error taxonomy. Exits non-zero if the budget gate (<90%) or the
 * schema-validity gate (<100%) fails.
 */
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, resolve } from "path";

import "../env";
import { getIntentProvider, PROMPT_VERSION, type ExtractionFormat } from "./provider";
import type { Intent } from "@rigbd/shared";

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

const silent = process.argv.includes("--quiet");

function classifyError(err: unknown): string {
  const e = err as { name?: string; message?: string } | null;
  const msg = e?.message ?? String(err);
  if (/zod/i.test(e?.name ?? "")) return "schema_validation";
  if (/abort|timeout/i.test(msg)) return "timeout";
  const http = msg.match(/OpenAI request failed \((\d+)\)/);
  if (http) return Number(http[1]) >= 500 ? "http_5xx" : "http_4xx";
  if (/JSON|Unexpected token|Unexpected end/i.test(msg)) return "json_parse";
  return "other";
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx];
}

async function main(): Promise<void> {
  const root = resolve(process.cwd(), "../..");
  const outIdx = process.argv.indexOf("--out");
  const outFile =
    outIdx > 0 && process.argv[outIdx + 1]
      ? resolve(process.cwd(), process.argv[outIdx + 1])
      : resolve(root, "docs/ai-evaluation.md");
  const scenarios = JSON.parse(readFileSync(resolve(process.cwd(), "evals/scenarios.json"), "utf8")) as Scenario[];
  const provider = getIntentProvider();
  if (!silent) console.log(`eval provider=${provider.name} model=${provider.model} prompt=${PROMPT_VERSION} scenarios=${scenarios.length}`);

  let budgetOk = 0;
  let budgetTotal = 0;
  let useOk = 0;
  let useTotal = 0;
  let brandOk = 0;
  let brandTotal = 0;
  let brandPrecisionSum = 0;
  let brandF1Sum = 0;
  let clarifyOk = 0;
  let clarifyTotal = 0;
  let bnBudgetOk = 0;
  let bnBudgetTotal = 0;
  let schemaOkCount = 0;
  let tokensTotal = 0;
  let tokensCount = 0;
  const latencies: number[] = [];
  const errors = new Map<string, number>();
  const rows: string[] = [];
  const failures: string[] = [];

  for (const s of scenarios) {
    let intent: Intent | null = null;
    let schemaOk = true;
    let errorKind: string | null = null;
    let latencyMs = 0;
    let tokens: number | null = null;
    let format: ExtractionFormat = provider.name === "mock" ? "mock" : "json_schema";
    try {
      const r = await provider.extractIntent(s.text);
      intent = r.intent;
      latencyMs = r.latencyMs;
      tokens = r.usage?.totalTokens ?? null;
      format = r.format;
    } catch (err) {
      schemaOk = false;
      errorKind = classifyError(err);
      errors.set(errorKind, (errors.get(errorKind) ?? 0) + 1);
      failures.push(`${s.id}: ${errorKind} — ${(err as Error).message.slice(0, 140)}`);
    }
    if (schemaOk) schemaOkCount++;
    latencies.push(latencyMs);
    if (tokens !== null) {
      tokensTotal += tokens;
      tokensCount++;
    }

    const exp = s.expected;
    const gotBudget = intent?.budgetBdt ?? null;
    const gotUse = intent?.primaryUse ?? null;
    const gotBrands = intent?.brands ?? [];
    const budgetPass = schemaOk && gotBudget === exp.budgetBdt;
    const usePass = exp.primaryUse === null || (schemaOk && gotUse === exp.primaryUse);
    const brandPass = schemaOk && exp.brands.every((b) => gotBrands.includes(b));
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
      const hits = exp.brands.filter((b) => gotBrands.includes(b)).length;
      const precision = gotBrands.length ? hits / gotBrands.length : 0;
      const recall = hits / exp.brands.length;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
      brandPrecisionSum += precision;
      brandF1Sum += f1;
    }
    if (exp.missingIncludes.length) {
      clarifyTotal++;
      if (clarifyPass) clarifyOk++;
    }

    if (!budgetPass) failures.push(`${s.id}: budget expected ${exp.budgetBdt ?? "null"} got ${gotBudget ?? "null"}`);
    if (!usePass) failures.push(`${s.id}: primaryUse expected ${exp.primaryUse} got ${gotUse ?? "null"}`);
    if (!brandPass) failures.push(`${s.id}: brands expected [${exp.brands.join(", ")}] got [${gotBrands.join(", ")}]`);
    if (!clarifyPass) failures.push(`${s.id}: missingFields expected to include [${exp.missingIncludes.join(", ")}] got [${(intent?.missingFields ?? []).join(", ")}]`);

    rows.push(
      `| ${s.id} | ${s.lang} | ${exp.budgetBdt ?? "—"} | ${gotBudget ?? "—"} | ${exp.primaryUse ?? "—"} | ${gotUse ?? "—"} | ${budgetPass ? "✓" : "✗"} | ${usePass ? "✓" : "✗"} | ${brandPass ? "✓" : "✗"} | ${clarifyPass ? "✓" : "✗"} | ${latencyMs || "—"} | ${tokens ?? "—"} | ${errorKind ?? format} |`,
    );
  }

  const pct = (n: number, d: number) => (d === 0 ? "—" : `${Math.round((n / d) * 100)}% (${n}/${d})`);
  const budgetAcc = budgetTotal ? budgetOk / budgetTotal : 1;
  const useAcc = useTotal ? useOk / useTotal : 1;
  const sortedLat = [...latencies].filter((n) => n > 0).sort((a, b) => a - b);
  const p50 = percentile(sortedLat, 0.5);
  const p95 = percentile(sortedLat, 0.95);
  const taxonomy = errors.size
    ? [...errors.entries()].map(([k, v]) => `${k} ×${v}`).join(", ")
    : "none";
  const brandPrecision = brandTotal ? `${Math.round((brandPrecisionSum / brandTotal) * 100)}%` : "—";
  const brandF1 = brandTotal ? `${Math.round((brandF1Sum / brandTotal) * 100)}%` : "—";
  const schemaRate = pct(schemaOkCount, scenarios.length);

  const report = [
    "# RigBd — AI evaluation (intent extraction)",
    "",
    `Provider: \`${provider.name}\` · Model: \`${provider.model}\` · Prompt: \`${PROMPT_VERSION}\` · Scenarios: ${scenarios.length} (EN/BN/Banglish, vague, impossible-budget, multi-use, injection)`,
    "",
    `Generated by \`pnpm --filter @rigbd/api eval:ai\` on ${new Date().toISOString().slice(0, 10)}.`,
    "",
    "| Metric | Result | Target |",
    "|---|---|---|",
    `| Budget extraction accuracy | ${pct(budgetOk, budgetTotal)} | ≥95% |`,
    `| Primary-use accuracy | ${pct(useOk, useTotal)} | ≥90% |`,
    `| Brand preference recall (scenarios with brands) | ${pct(brandOk, brandTotal)} | tracked |`,
    `| Brand preference precision / F1 | ${brandPrecision} / ${brandF1} | tracked |`,
    `| Clarification (missing-field) correctness | ${pct(clarifyOk, clarifyTotal)} | ≥90% |`,
    `| Bangla/Banglish budget accuracy | ${pct(bnBudgetOk, bnBudgetTotal)} | ≥90% |`,
    `| Schema-valid responses | ${schemaRate} | 100% |`,
    `| Latency p50 / p95 | ${p50} ms / ${p95} ms | tracked |`,
    `| Tokens (avg per call / total) | ${tokensCount ? `${Math.round(tokensTotal / tokensCount)} / ${tokensTotal}` : "—"} | tracked |`,
    `| Error taxonomy | ${taxonomy} | — |`,
    "",
    "Downstream guarantees (compatibility/budget/stock) are enforced by the deterministic builder + RigCheck unit tests, not by the LLM — see `apps/api/src/builds/rigcheck.test.ts`.",
    "",
    ...(failures.length
      ? ["### Scenarios needing attention", "", ...failures.map((f) => `- ${f}`), ""]
      : ["All 30 scenarios matched the expected extraction (budget, primary use, brand preferences and missing-field flags).", ""]),
    "| Scenario | Lang | Budget exp | Budget got | Use exp | Use got | B | U | Brand | Clarify | Latency (ms) | Tokens | Format |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, report, "utf8");
  if (!silent) {
    console.log(`budget=${pct(budgetOk, budgetTotal)} use=${pct(useOk, useTotal)} bn_budget=${pct(bnBudgetOk, bnBudgetTotal)} schema=${schemaRate} p50=${p50}ms p95=${p95}ms tokens=${tokensTotal}`);
    console.log(`wrote ${outFile}`);
  }
  if (budgetAcc < 0.9) {
    console.error("eval gate failed: budget accuracy below 90%");
    process.exit(1);
  }
  if (schemaOkCount < scenarios.length) {
    console.error(`eval gate failed: schema validity ${schemaOkCount}/${scenarios.length} (must be 100%)`);
    process.exit(1);
  }
  if (useAcc < 0.9) console.warn("eval warning: primary-use accuracy below 90%");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
