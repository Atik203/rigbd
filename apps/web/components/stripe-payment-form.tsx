"use client";

import { PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Elements } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";

let stripePromise: Promise<Stripe | null> | null = null;

function InnerForm({ clientSecret, orderId }: { clientSecret: string; orderId: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);
    let stripeError: { message?: string } | null = null;
    try {
      const result = await stripe.confirmPayment({
        elements,
        clientSecret,
        confirmParams: { return_url: `${window.location.origin}/orders/${orderId}` },
        redirect: "if_required",
      });
      stripeError = result.error ?? null;
    } catch {
      setBusy(false);
      setError("Payment could not be completed. Check your connection and try again.");
      return;
    }
    if (stripeError) {
      setBusy(false);
      setError(stripeError.message ?? "Payment failed");
      return;
    }
    // Reconcile with Stripe for the order page's first paint, but never block
    // navigation for more than a couple of seconds — the order page keeps
    // polling while the webhook catches up.
    await Promise.race([
      apiClient(`/api/v1/orders/${orderId}/sync-payment`, { method: "POST" }).catch(() => null),
      new Promise((resolve) => window.setTimeout(resolve, 2500)),
    ]);
    router.push(`/orders/${orderId}?placed=1`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-border bg-surface-1 p-4">
      <p className="font-semibold">Pay by card</p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Enter your card details to complete the order. Payments are encrypted and processed securely by Stripe.
      </p>
      <PaymentElement />
      {error ? (
        <p role="alert" className="rounded-[var(--radius-control)] border border-destructive/40 bg-destructive-soft px-3 py-2 text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={busy || !stripe || !elements} size="lg">
        {busy ? "Processing payment…" : "Pay now"}
      </Button>
    </form>
  );
}

export function StripePaymentForm({
  publishableKey,
  clientSecret,
  orderId,
}: {
  publishableKey: string;
  clientSecret: string;
  orderId: string;
}) {
  const promise = useMemo(() => {
    if (!publishableKey) return null;
    stripePromise ??= loadStripe(publishableKey);
    return stripePromise;
  }, [publishableKey]);

  if (!promise) {
    return (
      <p className="rounded-[var(--radius)] border p-4 text-sm text-destructive">
        Stripe publishable key is not configured on the web app
        (NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).
      </p>
    );
  }

  return (
    <Elements
      stripe={promise}
      options={{
        clientSecret,
        appearance: {
          theme: "flat",
          variables: {
            colorPrimary: "#a65a0b",
            colorText: "#0b1f18",
            colorBackground: "#ffffff",
            borderRadius: "8px",
            fontFamily: "system-ui, sans-serif",
          },
        },
      }}
    >
      <InnerForm clientSecret={clientSecret} orderId={orderId} />
    </Elements>
  );
}
