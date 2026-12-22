import { intentSchema, type Intent } from "@rigbd/shared";

import { INTENT_FEW_SHOT, INTENT_SYSTEM_PROMPT, PROMPT_VERSION } from "./prompts/v1";

export interface ExtractionResult {
  intent: Intent;
  provider: "openai" | "mock";
  model: string;
  latencyMs: number;
  promptVersion: string;
  raw: unknown;
}

export interface IntentProvider {
  readonly name: "openai" | "mock";
  readonly model: string;
  extractIntent(text: string): Promise<Omit<ExtractionResult, "provider" | "promptVersion"> & { provider: "openai" | "mock" }>;
}

const BN_DIGITS: Record<string, string> = {
  "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
  "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
};

export function normalizeBnDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => BN_DIGITS[d] ?? d);
}

function parseBudget(raw: string): number | null {
  const text = normalizeBnDigits(raw).replace(/\b(1080p|1440p|720p|4k)\b/gi, " ");
  const lakh = text.match(/([\d.]+)\s*(?:lakh|lac|লক্ষ)/i);
  if (lakh) return Math.round(Number(lakh[1]) * 100000);
  const hazar = text.match(/([\d.]+)\s*(?:hazar|thousand|হাজার|হাজা)/i);
  if (hazar) return Math.round(Number(hazar[1]) * 1000);
  const k = text.match(/([\d.]+)\s*k\b/i);
  const kIndex = k?.index ?? 0;
  if (k && !/mhz|ghz/i.test(text.slice(Math.max(0, kIndex - 12), kIndex))) {
    return Math.round(Number(k[1]) * 1000);
  }
  const comma = text.match(/([\d][\d,]{3,})\s*(?:টাকা|taka|bdt|tk)?/i);
  if (comma) return Number(comma[1].replaceAll(",", ""));
  const near = text.match(/(?:budget|under|within|মধ্যে|ভিতরে|টাকার|taka)[^0-9]{0,24}([\d][\d,]{3,})/i);
  if (near) return Number(near[1].replaceAll(",", ""));
  return null;
}

function parseUse(text: string): Intent["primaryUse"] {
  const t = text.toLowerCase();
  if (/stream|লাইভ|স্ট্রিম/.test(t)) return "streaming";
  if (/3d|render|blender|ভিডিও এডিট|video edit/.test(t)) return /3d|blender|render/.test(t) ? "3d" : "editing";
  if (/edit|premiere|after effects|photoshop|ভিডিও এডিট/.test(t)) return "editing";
  if (/cod|programming|software dev|প্রোগ্রাম|কোড/.test(t)) return "coding";
  if (/gam|esport|fps|গেম/.test(t)) return "gaming";
  if (/office|excel|ms word|brows|অফিস|লাইট|light use/.test(t)) return "office";
  return "general";
}

function parseBrands(text: string): string[] {
  const brands: string[] = [];
  const add = (b: string) => {
    if (!brands.includes(b)) brands.push(b);
  };
  if (/nvidia|geforce|\brtx\b/i.test(text)) add("NVIDIA");
  if (/amd|radeon|ryzen/i.test(text)) add("AMD");
  if (/\bintel\b|core i[3579]/i.test(text)) add("Intel");
  if (/asus|rog\b/i.test(text)) add("ASUS");
  if (/msi/i.test(text)) add("MSI");
  if (/gigabyte/i.test(text)) add("Gigabyte");
  return brands;
}

export function mockExtractIntent(rawText: string): Intent {
  const text = normalizeBnDigits(rawText);
  const budgetBdt = parseBudget(text);
  const primaryUse = parseUse(text);
  const targetMatch = text.match(/\b(1080p|1440p|4k|720p)\b/i);
  const formFactor = /mini[-\s]?itx|\bitx\b|small form|ছোট/i.test(text)
    ? "ITX"
    : /micro[-\s]?atx|\bmatx\b/i.test(text)
      ? "mATX"
      : /\batx\b/i.test(text)
        ? "ATX"
        : null;
  const color = /white|সাদা/i.test(text) ? "White" : /black|কালো/i.test(text) ? "Black" : null;
  const missingFields: string[] = [];
  if (budgetBdt === null) missingFields.push("budgetBdt");
  if (primaryUse === "general") missingFields.push("primaryUse");
  const confidence = budgetBdt !== null && primaryUse !== "general" ? 0.9 : budgetBdt !== null ? 0.6 : 0.35;
  return intentSchema.parse({
    budgetBdt,
    primaryUse,
    target: targetMatch ? targetMatch[1].toUpperCase() : null,
    brands: parseBrands(text),
    avoidBrands: [],
    formFactor,
    color,
    notes: null,
    confidence,
    missingFields,
  });
}

class MockProvider implements IntentProvider {
  readonly name = "mock" as const;
  readonly model = "mock-deterministic-v1";
  async extractIntent(text: string): Promise<Omit<ExtractionResult, "promptVersion">> {
    const started = Date.now();
    const intent = mockExtractIntent(text);
    return { intent, provider: "mock", model: this.model, latencyMs: Date.now() - started, raw: intent };
  }
}

class OpenAiProvider implements IntentProvider {
  readonly name = "openai" as const;
  readonly model: string;
  constructor(model: string) {
    this.model = model;
  }
  async extractIntent(text: string): Promise<Omit<ExtractionResult, "promptVersion">> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
    const started = Date.now();
    const messages = [
      { role: "system", content: INTENT_SYSTEM_PROMPT },
      ...INTENT_FEW_SHOT.flatMap((ex) => [
        { role: "user", content: ex.user },
        { role: "assistant", content: ex.assistant },
      ]),
      { role: "user", content: text },
    ];
    // Newer chat models (gpt-5+/gpt-6/o-series) reject `max_tokens` and fixed
    // `temperature`; use the modern token param and only send temperature on
    // models that support it.
    const isModernFamily = /^(gpt-5|gpt-6|o\d)/i.test(this.model);
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: this.model,
        messages,
        response_format: { type: "json_object" },
        max_completion_tokens: 800,
        ...(isModernFamily ? {} : { temperature: 0 }),
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      throw new Error(`OpenAI request failed (${res.status}): ${await res.text()}`);
    }
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content ?? "{}";
    const parsed: unknown = JSON.parse(content);
    const intent = intentSchema.parse(parsed);
    return { intent, provider: "openai", model: this.model, latencyMs: Date.now() - started, raw: parsed };
  }
}

export function getIntentProvider(): IntentProvider {
  const mode = process.env.LLM_PROVIDER ?? "auto";
  if (mode === "mock") return new MockProvider();
  if (mode === "openai") return new OpenAiProvider(process.env.OPENAI_MODEL ?? "gpt-6-luna");
  return process.env.OPENAI_API_KEY
    ? new OpenAiProvider(process.env.OPENAI_MODEL ?? "gpt-6-luna")
    : new MockProvider();
}

export { PROMPT_VERSION };
