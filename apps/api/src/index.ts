import cors from "cors";
import type { NextFunction, Request, Response } from "express";
import express from "express";
import helmet from "helmet";
import { ZodError } from "zod";

import { env } from "./env";
import { requestContext, requestIdOf } from "./http";
import { registerStripeWebhook } from "./payments";
import { registerRoutes } from "./routes";

export const app = express();

app.disable("x-powered-by");
app.use(requestContext);
app.use(helmet());
app.use(
  cors({
    origin: env.webOrigin,
    credentials: true,
  }),
);
registerStripeWebhook(app);
app.use(express.json({ limit: "100kb" }));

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
export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  const requestId = requestIdOf(res);
  if (err instanceof ZodError) {
    res.status(400).json({
      ok: false,
      error: { code: "VALIDATION_ERROR", message: err.issues[0]?.message ?? "Validation failed" },
    });
    return;
  }
  // Client errors we raised (apiError) and body-parser 4xx errors are safe to echo.
  const statusCode = (err as { statusCode?: number }).statusCode;
  if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
    res.status(statusCode).json({
      ok: false,
      error: {
        code: (err as { code?: string }).code ?? "REQUEST_ERROR",
        message: err.message,
        requestId,
      },
    });
    return;
  }
  // Never leak internal error messages (driver, Stripe, env, stack) to clients.
  console.error(`[${requestId}] ${req.method} ${req.path} failed:`, err);
  res.status(500).json({
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
      requestId,
    },
  });
}

app.use(errorHandler);

if (require.main === module) {
  app.listen(env.port, () => {
    console.log(`rigbd-api listening on http://localhost:${env.port}`);
  });
}
