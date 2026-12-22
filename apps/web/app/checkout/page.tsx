"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { StripePaymentForm } from "@/components/stripe-payment-form";
import { Button } from "@/components/ui/button";
import { apiClient, getSession, type AddressView, type CartResult, type CheckoutResult } from "@/lib/api";
import { formatBDT } from "@/lib/format";

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartResult | null>(null);
  const [addresses, setAddresses] = useState<AddressView[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [useNew, setUseNew] = useState(false);
  const [form, setForm] = useState({ fullName: "", phone: "", street: "", city: "", district: "", postalCode: "" });
  const [placing, setPlacing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [payment, setPayment] = useState<CheckoutResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const user = await getSession();
      if (cancelled) return;
      if (!user) throw new Error("Sign in to check out.");
      const [c, a] = await Promise.all([
        apiClient<{ cart: CartResult }>("/api/v1/cart"),
        apiClient<{ addresses: AddressView[] }>("/api/v1/users/me/addresses"),
      ]);
      if (cancelled) return;
      setCart(c.cart);
      setAddresses(a.addresses);
      const def = a.addresses.find((x) => x.is_default) ?? a.addresses[0];
      if (def) setSelectedId(def.id);
      else setUseNew(true);
    })().catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Could not load checkout");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function placeOrder() {
    setPlacing(true);
    setError(null);
    try {
      const body = useNew
        ? { shippingAddress: { ...form, district: form.district || undefined, postalCode: form.postalCode || undefined }, saveAddress: true }
        : { addressId: selectedId };
      const result = await apiClient<CheckoutResult>("/api/v1/checkout", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setPayment(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setPlacing(false);
    }
  }

  async function confirmMock() {
    if (!payment) return;
    setConfirming(true);
    setError(null);
    try {
      await apiClient("/api/v1/payments/mock/confirm", {
        method: "POST",
        body: JSON.stringify({ orderId: payment.order.id }),
      });
      router.push(`/orders/${payment.order.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mock confirmation failed");
    } finally {
      setConfirming(false);
    }
  }

  if (error && !cart) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16 text-center">
        <p className="label-mono text-primary">[ Checkout ]</p>
        <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">CHECKOUT</h1>
        <p className="mt-4 text-muted-foreground">{error}</p>
        <Link href="/login" className="mt-4 inline-block underline">Sign in</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <p className="label-mono text-primary">[ Checkout ]</p>
      <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">CHECKOUT</h1>

      {!cart ? (
        <p className="mt-6 text-muted-foreground">Loading…</p>
      ) : payment ? (
        <div className="mt-6 flex flex-col gap-4">
          <p className="rounded-[var(--radius)] border border-success/50 bg-success/10 p-3 text-sm text-success">
            Order <strong>{payment.order.order_number}</strong> created — complete payment to confirm it.
          </p>
          {payment.payment.provider === "stripe" && payment.payment.clientSecret ? (
            <StripePaymentForm
              publishableKey={payment.payment.publishableKey}
              clientSecret={payment.payment.clientSecret}
              orderId={payment.order.id}
            />
          ) : (
            <div className="rounded-[var(--radius)] border p-4">
              <p className="font-medium">Demo payment (mock provider)</p>
              <p className="mt-1 text-sm text-muted-foreground">
                No Stripe keys are configured, so this demo confirms payment instantly.
                Configure Stripe test keys to exercise the real PaymentIntent + webhook flow.
              </p>
              <Button onClick={confirmMock} disabled={confirming} size="lg" className="mt-3">
                {confirming ? "Confirming…" : `Confirm demo payment of ${formatBDT(cart.total)}`}
              </Button>
            </div>
          )}
          <Link href={`/orders/${payment.order.id}`} className="text-sm underline">
            View order (webhook may still be processing)
          </Link>
        </div>
      ) : cart.items.length === 0 ? (
        <p className="mt-6 text-muted-foreground">
          Your cart is empty. <Link href="/catalog" className="underline">Browse products</Link>
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          <section className="rounded-[var(--radius)] border p-4">
            <h2 className="font-semibold">Delivery address</h2>
            <div className="mt-3 flex flex-col gap-2">
              {addresses.map((a) => (
                <label key={a.id} className="flex items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="address"
                    checked={!useNew && selectedId === a.id}
                    onChange={() => { setSelectedId(a.id); setUseNew(false); }}
                    className="mt-1"
                  />
                  <span>
                    <strong>{a.full_name}</strong> · {a.phone}
                    <br />
                    <span className="text-muted-foreground">
                      {a.street}, {a.city}{a.district ? `, ${a.district}` : ""}{a.postal_code ? ` ${a.postal_code}` : ""}
                    </span>
                  </span>
                </label>
              ))}
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="address" checked={useNew} onChange={() => setUseNew(true)} />
                Use a new address
              </label>
            </div>
            {useNew ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["fullName", "Full name"],
                    ["phone", "Phone"],
                    ["street", "Street address"],
                    ["city", "City"],
                    ["district", "District (optional)"],
                    ["postalCode", "Postal code (optional)"],
                  ] as const
                ).map(([key, label]) => (
                  <input
                    key={key}
                    required={key !== "district" && key !== "postalCode"}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    placeholder={label}
                    className="rounded-md border bg-background px-3 py-2 text-sm"
                  />
                ))}
              </div>
            ) : null}
          </section>

          <section className="rounded-[var(--radius)] border p-4">
            <h2 className="font-semibold">Order summary</h2>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {cart.items.map((i) => (
                <li key={i.cart_item_id} className="flex justify-between">
                  <span>{i.name} × {i.quantity}</span>
                  <span>{formatBDT(Number(i.price) * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 flex flex-col gap-1 border-t pt-2 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatBDT(cart.subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Delivery</dt><dd>{cart.deliveryFee === 0 ? "Free" : formatBDT(cart.deliveryFee)}</dd></div>
              <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd>{formatBDT(cart.total)}</dd></div>
            </dl>
          </section>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button size="lg" onClick={placeOrder} disabled={placing || (!useNew && !selectedId)}>
            {placing ? "Placing order…" : "Place order"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Demo store: payments run in Stripe test mode (or the built-in mock provider) — no real charges.
          </p>
        </div>
      )}
      {error && cart ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
    </main>
  );
}
