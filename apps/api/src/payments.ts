import express, { type Express, type Request, type Response } from "express";
import Stripe from "stripe";

import { getDb } from "./db";
import { requestIdOf } from "./http";

export type PaymentMode = "stripe" | "mock";

export function paymentMode(): PaymentMode {
  const configured = process.env.PAYMENT_PROVIDER;
  if (configured === "mock") return "mock";
  if (configured === "stripe") return "stripe";
  if (process.env.STRIPE_SECRET_KEY) return "stripe";
  // Never silently fall back to mock in production.
  if (process.env.NODE_ENV === "production") {
    throw new Error("PAYMENT_PROVIDER must be set to 'stripe' (or 'mock' explicitly) in production");
  }
  return "mock";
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

/**
 * Idempotently mark an order paid. Returns true if the order is now paid.
 * Orders whose shipments are all cancelled are never marked paid (a late
 * PaymentIntent success after cancellation is ignored; the intent is cancelled
 * when the order is cancelled).
 */
export async function confirmOrderPaid(orderId: string): Promise<boolean> {
  const sql = getDb();
  const rows = await sql`
    update orders set payment_status = 'paid', paid_at = now()
    where id = ${orderId} and payment_status = 'unpaid'
      and exists (
        select 1 from sub_orders so where so.order_id = orders.id and so.status <> 'cancelled'
      )
    returning id`;
  if (rows.length) return true;
  const [existing] = await sql`select payment_status from orders where id = ${orderId}`;
  return existing?.payment_status === "paid";
}

/** Cancel an open Stripe PaymentIntent (best-effort) when an unpaid order is cancelled. */
export async function cancelStripePaymentIntent(paymentRef: string | null | undefined): Promise<void> {
  if (!paymentRef || !paymentRef.startsWith("pi_")) return;
  if (paymentMode() !== "stripe") return;
  try {
    await stripeClient().paymentIntents.cancel(paymentRef);
  } catch {
    // Already cancelled, succeeded or finalised — nothing more to do here.
  }
}

/** Refund a paid Stripe PaymentIntent in full. Throws if Stripe rejects the refund. */
export async function refundStripePayment(paymentRef: string | null | undefined): Promise<void> {
  if (!paymentRef || !paymentRef.startsWith("pi_")) {
    throw new Error("No Stripe payment reference on this order");
  }
  await stripeClient().refunds.create({ payment_intent: paymentRef });
}

export interface ResumePaymentResult extends PaymentIntentResult {
  alreadyPaid: boolean;
}

/**
 * Resume an unpaid online order (retry payment from the order page).
 * Reuses the existing Stripe PaymentIntent when it is still payable, creates a
 * fresh one if the old intent was cancelled or amounts no longer match, and
 * reconciles an already-succeeded intent immediately.
 */
export async function resumeOrCreatePaymentIntent(order: {
  id: string;
  orderNumber: string;
  total: number;
  payment_ref: string | null;
}): Promise<ResumePaymentResult> {
  const publishableKey =
    process.env.STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";
  if (paymentMode() === "mock") {
    let ref = order.payment_ref;
    if (!ref) {
      ref = `mock_pi_${order.orderNumber}`;
      const sql = getDb();
      await sql`update orders set payment_provider = 'mock', payment_ref = ${ref} where id = ${order.id}`;
    }
    return { provider: "mock", paymentIntentId: ref, clientSecret: null, publishableKey: "", alreadyPaid: false };
  }
  const stripe = stripeClient();
  const expectedAmount = Math.round(Number(order.total) * 100);
  if (order.payment_ref && order.payment_ref.startsWith("pi_")) {
    try {
      const existing = await stripe.paymentIntents.retrieve(order.payment_ref);
      if (
        existing.status === "succeeded" &&
        existing.amount === expectedAmount &&
        existing.currency === "bdt" &&
        existing.metadata?.order_id === order.id
      ) {
        await confirmOrderPaid(order.id);
        return { provider: "stripe", paymentIntentId: existing.id, clientSecret: null, publishableKey, alreadyPaid: true };
      }
      const reusable =
        ["requires_payment_method", "requires_confirmation", "requires_action", "processing"].includes(existing.status) &&
        existing.amount === expectedAmount &&
        existing.currency === "bdt" &&
        Boolean(existing.client_secret);
      if (reusable && existing.client_secret) {
        return {
          provider: "stripe",
          paymentIntentId: existing.id,
          clientSecret: existing.client_secret,
          publishableKey,
          alreadyPaid: false,
        };
      }
      if (!["succeeded", "canceled"].includes(existing.status)) {
        await stripe.paymentIntents.cancel(existing.id).catch(() => null);
      }
    } catch {
      // Stale or missing PaymentIntent — create a fresh one below.
    }
  }
  const created = await createPaymentIntent({ id: order.id, orderNumber: order.orderNumber, total: order.total });
  return { ...created, alreadyPaid: false };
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
        res.status(400).json({ ok: false, error: { code: "WEBHOOK_NOT_CONFIGURED", message: "Webhook is not configured" } });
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
        console.error(`[${requestIdOf(res)}] Stripe webhook signature verification failed:`, (err as Error).message);
        res.status(400).json({ ok: false, error: { code: "INVALID_SIGNATURE", message: "Invalid webhook signature" } });
        return;
      }
      try {
        if (event.type === "payment_intent.succeeded") {
          const pi = event.data.object as Stripe.PaymentIntent;
          const orderId = pi.metadata?.order_id;
          if (orderId) {
            const sql = getDb();
            const [order] = await sql`
              select id, payment_ref, total, payment_status from orders where id = ${orderId}`;
            const expectedAmount = order ? Math.round(Number(order.total) * 100) : -1;
            const matches =
              Boolean(order) &&
              order.payment_ref === pi.id &&
              pi.amount === expectedAmount &&
              pi.currency === "bdt";
            if (matches) await confirmOrderPaid(orderId);
          }
        }
      } catch (err) {
        // Return 500 so Stripe retries delivery instead of silently losing the event.
        console.error(`[${requestIdOf(res)}] Stripe webhook handling failed:`, (err as Error).message);
        res.status(500).json({ ok: false, error: { code: "WEBHOOK_FAILED", message: "Webhook handling failed" } });
        return;
      }
      res.json({ received: true });
    },
  );
}
