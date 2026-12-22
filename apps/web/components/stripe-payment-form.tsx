"use client";

import { PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Elements } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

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
    const { error: stripeError } = await stripe.confirmPayment({
      elements,
      clientSecret,
      confirmParams: { return_url: `${window.location.origin}/orders/${orderId}` },
      redirect: "if_required",
    });
    setBusy(false);
    if (stripeError) {
      setError(stripeError.message ?? "Payment failed");
      return;
    }
    router.push(`/orders/${orderId}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-[var(--radius)] border p-4">
      <p className="font-medium">Pay by card</p>
      <p className="text-xs text-muted-foreground">
        Enter your card details to complete the order. Payments are encrypted and processed by Stripe.
      </p>
      <PaymentElement />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" disabled={busy || !stripe || !elements} size="lg">
        {busy ? "Processing…" : "Pay now"}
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
    <Elements stripe={promise} options={{ clientSecret, appearance: { theme: "stripe" } }}>
      <InnerForm clientSecret={clientSecret} orderId={orderId} />
    </Elements>
  );
}
