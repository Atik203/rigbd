import express, { type Express, type Request, type Response } from "express";
import Stripe from "stripe";

import { getDb } from "./db";

export type PaymentMode = "stripe" | "mock";

export function paymentMode(): PaymentMode {
  if (process.env.PAYMENT_PROVIDER === "mock") return "mock";
  if (process.env.PAYMENT_PROVIDER === "stripe") return "stripe";
  return process.env.STRIPE_SECRET_KEY ? "stripe" : "mock";
}

function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key);
}

export interface PaymentIntentResult {
  provider: PaymentMode;
  paymentIntentId: string;
  clientSecret: string | null;
  publishableKey: string;
}

export async function createPaymentIntent(order: {
  id: string;
  orderNumber: string;
  total: number;
}): Promise<PaymentIntentResult> {
  const sql = getDb();
  if (paymentMode() === "mock") {
    const paymentIntentId = `mock_pi_${order.orderNumber}`;
    await sql`update orders set payment_provider = 'mock', payment_ref = ${paymentIntentId} where id = ${order.id}`;
    return { provider: "mock", paymentIntentId, clientSecret: null, publishableKey: "" };
  }
  const stripe = stripeClient();
  const pi = await stripe.paymentIntents.create({
    amount: Math.round(order.total * 100),
    currency: "bdt",
    automatic_payment_methods: { enabled: true },
    metadata: { order_id: order.id, order_number: order.orderNumber },
  });
  await sql`update orders set payment_provider = 'stripe', payment_ref = ${pi.id} where id = ${order.id}`;
  return {
    provider: "stripe",
    paymentIntentId: pi.id,
    clientSecret: pi.client_secret,
    publishableKey:
      process.env.STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
  };
}

/** Idempotently mark an order paid. Returns true if the order is now paid. */
export async function confirmOrderPaid(orderId: string): Promise<boolean> {
  const sql = getDb();
  const rows = await sql`
    update orders set payment_status = 'paid', paid_at = now()
    where id = ${orderId} and payment_status = 'unpaid'
    returning id`;
  if (rows.length) return true;
  const [existing] = await sql`select payment_status from orders where id = ${orderId}`;
  return existing?.payment_status === "paid";
}

/**
 * Reconcile an order's payment synchronously with Stripe. The webhook remains
 * the source of truth for async events, but calling this right after
 * `confirmPayment` (or while the buyer waits on the order page) removes the
 * perceived delay between paying and seeing "Paid".
 */
export async function syncStripePayment(order: {
  id: string;
  payment_ref: string | null;
  total: number;
  payment_status: string;
}): Promise<boolean> {
  if (order.payment_status === "paid") return true;
  if (paymentMode() !== "stripe" || !order.payment_ref || !order.payment_ref.startsWith("pi_")) return false;
  try {
    const pi = await stripeClient().paymentIntents.retrieve(order.payment_ref);
    const expectedAmount = Math.round(Number(order.total) * 100);
    if (
      pi.status === "succeeded" &&
      pi.metadata?.order_id === order.id &&
      pi.amount === expectedAmount &&
      pi.currency === "bdt"
    ) {
      await confirmOrderPaid(order.id);
      return true;
    }
  } catch {
    // Transient Stripe error — the signed webhook will reconcile the order.
  }
  return false;
}

/** Mount BEFORE express.json() so the raw body is preserved for signature checks. */
export function registerStripeWebhook(app: Express): void {
  app.post(
    "/api/v1/payments/webhook/stripe",
    express.raw({ type: "application/json" }),
    async (req: Request, res: Response) => {
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!secret) {
        res.status(400).json({ ok: false, error: { code: "WEBHOOK_NOT_CONFIGURED", message: "Stripe webhook secret is not set" } });
        return;
      }
      let event: Stripe.Event;
      try {
        event = stripeClient().webhooks.constructEvent(
          req.body as Buffer,
          req.header("stripe-signature") ?? "",
          secret,
        );
      } catch (err) {
        res.status(400).json({ ok: false, error: { code: "INVALID_SIGNATURE", message: (err as Error).message } });
        return;
      }
      if (event.type === "payment_intent.succeeded") {
        const pi = event.data.object as Stripe.PaymentIntent;
        const orderId = pi.metadata?.order_id;
        if (orderId) await confirmOrderPaid(orderId);
      }
      res.json({ received: true });
    },
  );
}
