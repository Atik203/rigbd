import { readFileSync } from "fs";
import { resolve } from "path";

import { intentSchema } from "@rigbd/shared";
import { describe, expect, it } from "vitest";

import { mockExtractIntent } from "./provider";

interface Scenario {
  id: string;
  lang: string;
  text: string;
  expected: { budgetBdt: number | null; primaryUse: string | null; brands: string[]; missingIncludes: string[] };
}

const scenarios = JSON.parse(readFileSync(resolve(__dirname, "../../evals/scenarios.json"), "utf8")) as Scenario[];

/**
 * Offline eval gate (runs in CI via `pnpm test`): the deterministic mock
 * extractor must keep 100% schema validity and ≥90% budget accuracy on the
 * 30-scenario set so offline dev never drifts from the contract.
 */
describe("mock intent-extraction eval gate", () => {
  it("keeps 100% schema validity and ≥90% budget accuracy across all 30 scenarios", () => {
    let schemaOk = 0;
    let budgetOk = 0;
    let budgetTotal = 0;
    const misses: string[] = [];
    for (const s of scenarios) {
      let intent;
      try {
        intent = intentSchema.parse(mockExtractIntent(s.text));
        schemaOk++;
      } catch {
        misses.push(`${s.id}: schema invalid`);
        continue;
      }
      if (s.expected.budgetBdt !== null) {
        budgetTotal++;
        if (intent.budgetBdt === s.expected.budgetBdt) budgetOk++;
        else misses.push(`${s.id}: budget expected ${s.expected.budgetBdt} got ${intent.budgetBdt}`);
      }
    }
    expect(scenarios.length).toBe(30);
    expect(schemaOk, misses.join("; ")).toBe(scenarios.length);
    expect(budgetTotal).toBeGreaterThan(0);
    expect(budgetOk / budgetTotal, misses.join("; ")).toBeGreaterThanOrEqual(0.9);
  });
});
