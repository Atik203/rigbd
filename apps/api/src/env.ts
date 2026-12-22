import { existsSync } from "fs";
import { resolve } from "path";

import dotenv from "dotenv";

// Load repo-root .env.local first (monorepo developer env), then app-local overrides.
for (const candidate of [resolve(process.cwd(), "../../.env.local"), resolve(process.cwd(), ".env.local")]) {
  if (existsSync(candidate)) dotenv.config({ path: candidate });
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "",
  imageMode: process.env.IMAGE_MODE ?? "reference",
};

export function getJwtSecret(): string {
  if (env.jwtSecret) return env.jwtSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET is required in production");
  }
  return "dev-only-insecure-secret-change-me";
}
