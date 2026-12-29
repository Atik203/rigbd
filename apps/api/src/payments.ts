import express, { type Express, type Request, type Response } from "express";
import Stripe from "stripe";

import { getDb } from "./db";
import { requestIdOf } from "./http";
import { recordOrderEvent } from "./order-events";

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
  // Explicit timeout + one retry: a hung Stripe call must never hold the
  // serverless function (maxDuration 30 s) or the serialized DB queue open.
  return new Stripe(key, { timeout: 10_000, maxNetworkRetries: 1 });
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
    where id = ${orderId} and payment_status in ('unpaid', 'failed')
      and exists (
        select 1 from sub_orders so where so.order_id = orders.id and so.status <> 'cancelled'
      )
    returning id`;
  if (rows.length) {
    await recordOrderEvent(sql, { orderId, type: "payment_paid", message: "Payment received." });
    return true;
  }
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

/**
 * Refund part (or all) of a paid Stripe PaymentIntent. `amountBdt` is in BDT
 * and converted to poisha; the optional idempotency key lets retries reuse a
 * single Stripe refund. Returns the Stripe refund id. Throws on rejection.
 */
export async function refundStripeAmount(
  paymentRef: string | null | undefined,
  amountBdt: number,
  idempotencyKey?: string,
): Promise<string> {
  if (!paymentRef || !paymentRef.startsWith("pi_")) {
    throw new Error("No Stripe payment reference on this order");
  }
  const amount = Math.round(amountBdt * 100);
  if (!(amount > 0)) throw new Error("Refund amount must be positive");
  const refund = await stripeClient().refunds.create(
    { payment_intent: paymentRef, amount },
    idempotencyKey ? { idempotencyKey } : undefined,
  );
  return refund.id;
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
      const sql = getDb();
      const requestId = requestIdOf(res);
      // Delivery dedupe: Stripe retries events; process each event id once.
      try {
        const [seen] = await sql`
          insert into webhook_events (event_id, provider, type) values (${event.id}, 'stripe', ${event.type})
          on conflict (event_id) do nothing
          returning event_id`;
        if (!seen) {
          res.json({ received: true, duplicate: true });
          return;
        }
      } catch (err) {
        console.error(`[${requestId}] Stripe webhook dedupe write failed:`, (err as Error).message);
        res.status(500).json({ ok: false, error: { code: "WEBHOOK_FAILED", message: "Webhook handling failed" } });
        return;
      }
      try {
        if (event.type === "payment_intent.succeeded") {
          const pi = event.data.object as Stripe.PaymentIntent;
          const orderId = pi.metadata?.order_id;
          if (orderId) {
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
        } else if (event.type === "payment_intent.payment_failed") {
          const pi = event.data.object as Stripe.PaymentIntent;
          const orderId = pi.metadata?.order_id;
          if (orderId) {
            const [order] = await sql`
              select id, payment_ref, payment_status from orders where id = ${orderId}`;
            if (order && order.payment_ref === pi.id && order.payment_status === "unpaid") {
              await sql`update orders set payment_status = 'failed' where id = ${orderId} and payment_status = 'unpaid'`;
              await recordOrderEvent(sql, {
                orderId,
                type: "payment_failed",
                message: "Card payment attempt failed — you can try again from the order page.",
                metadata: { payment_intent: pi.id, reason: pi.last_payment_error?.code ?? null },
              });
            }
          }
        } else if (event.type === "charge.refunded") {
          const charge = event.data.object as Stripe.Charge;
          const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
          if (pi) {
            const [order] = await sql`select id, total, payment_status from orders where payment_ref = ${pi} limit 1`;
            if (order) {
              const refundedCents = Number(charge.amount_refunded ?? 0);
              const expected = Math.round(Number(order.total) * 100);
              const fully = charge.refunded === true || refundedCents >= expected;
              await recordOrderEvent(sql, {
                orderId: String(order.id),
                type: "charge_refunded",
                visibility: "internal",
                message: fully
                  ? "Stripe reports this payment as fully refunded."
                  : "Stripe reports a partial refund on this payment.",
                metadata: { amount_refunded_cents: refundedCents, fully },
              });
              if (fully && order.payment_status === "paid") {
                await sql`update orders set payment_status = 'refunded' where id = ${order.id} and payment_status = 'paid'`;
              }
            }
          }
        }
      } catch (err) {
        // Return 500 so Stripe retries delivery; drop the dedupe row so the retry is processed.
        await sql`delete from webhook_events where event_id = ${event.id}`.catch(() => null);
        console.error(`[${requestId}] Stripe webhook handling failed:`, (err as Error).message);
        res.status(500).json({ ok: false, error: { code: "WEBHOOK_FAILED", message: "Webhook handling failed" } });
        return;
      }
      res.json({ received: true });
    },
  );
}
