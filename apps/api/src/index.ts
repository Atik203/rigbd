import cors from "cors";
import type { NextFunction, Request, Response } from "express";
import express from "express";
import helmet from "helmet";
import { ZodError } from "zod";

import { env } from "./env";
import { registerStripeWebhook } from "./payments";
import { registerRoutes } from "./routes";

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.webOrigin,
    credentials: true,
  }),
);
registerStripeWebhook(app);
app.use(express.json());

const health = (_req: Request, res: Response) => {
  res.json({
    ok: true,
    data: { status: "ok", service: "rigbd-api", timestamp: new Date().toISOString() },
  });
};

app.get("/health", health);
app.get("/api/v1/health", health);

registerRoutes(app);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ ok: false, error: { code: "NOT_FOUND", message: "Route not found" } });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const statusCode = (err as { statusCode?: number }).statusCode;
  if (statusCode) {
    res.status(statusCode).json({
      ok: false,
      error: { code: (err as { code?: string }).code ?? "ERROR", message: err.message },
    });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      ok: false,
      error: { code: "VALIDATION_ERROR", message: err.issues[0]?.message ?? "Validation failed" },
    });
    return;
  }
  console.error(err);
  res.status(500).json({ ok: false, error: { code: "INTERNAL_ERROR", message: err.message } });
});

if (require.main === module) {
  app.listen(env.port, () => {
    console.log(`rigbd-api listening on http://localhost:${env.port}`);
  });
}
