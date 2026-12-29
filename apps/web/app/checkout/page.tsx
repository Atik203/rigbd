"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Banknote, CreditCard, MapPin, ShieldCheck, Truck } from "lucide-react";

import { StripePaymentForm } from "@/components/stripe-payment-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, getSession, type AddressView, type CartResult, type CheckoutResult } from "@/lib/api";
import { emitCartCount } from "@/lib/cart-events";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

type DeliveryZone = "inside_dhaka" | "outside_dhaka";
type PaymentMethod = "cod" | "online";

const ZONE_FEE: Record<DeliveryZone, number> = { inside_dhaka: 80, outside_dhaka: 130 };
const ZONE_LABEL: Record<DeliveryZone, string> = { inside_dhaka: "Inside Dhaka", outside_dhaka: "Outside Dhaka" };

const DISTRICTS = [
  "Dhaka",
  "Gazipur",
  "Narayanganj",
  "Chattogram",
  "Sylhet",
  "Khulna",
  "Rajshahi",
  "Barishal",
  "Rangpur",
  "Mymensingh",
  "Cumilla",
  "Other district",
];

function inferZone(address: { district?: string | null; city?: string | null }): DeliveryZone {
  const hay = `${address.district ?? ""} ${address.city ?? ""}`.toLowerCase();
  return hay.includes("dhaka") ? "inside_dhaka" : "outside_dhaka";
}

const EMPTY_FORM = { fullName: "", phone: "", street: "", city: "", district: "Dhaka", postalCode: "" };

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartResult | null>(null);
  const [addresses, setAddresses] = useState<AddressView[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [useNew, setUseNew] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [zone, setZone] = useState<DeliveryZone>("inside_dhaka");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [payment, setPayment] = useState<CheckoutResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlZone = params.get("zone");
        const user = await getSession();
        if (cancelled) return;
        if (!user) {
          setNeedsLogin(true);
          setError("Sign in to check out.");
          return;
        }
        const [c, a] = await Promise.all([
          apiClient<{ cart: CartResult }>("/api/v1/cart"),
          apiClient<{ addresses: AddressView[] }>("/api/v1/users/me/addresses"),
        ]);
        if (cancelled) return;
        setCart(c.cart);
        setAddresses(a.addresses);
        const def = a.addresses.find((x) => x.is_default) ?? a.addresses[0];
        if (def) {
          setSelectedId(def.id);
          if (urlZone === "inside_dhaka" || urlZone === "outside_dhaka") setZone(urlZone);
          else setZone(inferZone(def));
        } else {
          setUseNew(true);
          if (urlZone === "inside_dhaka" || urlZone === "outside_dhaka") setZone(urlZone);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load checkout");
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // One key per checkout attempt: double-clicks and network retries replay the
  // same order instead of creating duplicates (server unique index enforces it).
  const idempotencyKeyRef = useRef("");

  const itemCount = useMemo(() => (cart?.items ?? []).reduce((n, i) => n + i.quantity, 0), [cart]);
  const subtotal = Number(cart?.subtotal ?? 0);
  const deliveryFee = cart && cart.items.length > 0 ? ZONE_FEE[zone] : 0;
  const total = subtotal + deliveryFee;

  async function placeOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || !cart || cart.items.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const body = useNew
        ? {
            shippingAddress: {
              fullName: form.fullName.trim(),
              phone: form.phone.trim(),
              street: form.street.trim(),
              city: form.city.trim(),
              district: form.district || undefined,
              postalCode: form.postalCode.trim() || undefined,
            },
            saveAddress: true,
            paymentMethod,
            deliveryZone: zone,
          }
        : { addressId: selectedId, paymentMethod, deliveryZone: zone };
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `co-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      }
      const result = await apiClient<CheckoutResult>("/api/v1/checkout", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKeyRef.current },
        body: JSON.stringify(body),
      });
      // Cart is cleared server-side once the order is created.
      setCart((prev) => (prev ? { ...prev, items: [], subtotal: 0, deliveryFee: 0, total: 0 } : prev));
      emitCartCount(0);
      if (paymentMethod === "cod" || !result.payment) {
        router.push(`/orders/${result.order.id}?placed=cod`);
        router.refresh();
        return;
      }
      setPayment(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setSubmitting(false);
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
      router.push(`/orders/${payment.order.id}?placed=1`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mock confirmation failed");
    } finally {
      setConfirming(false);
    }
  }

  if (needsLogin) {
    return (
      <main className="container-page py-14 sm:py-20">
        <div className="mx-auto max-w-lg rounded-[var(--radius-panel)] border border-border bg-surface-1 p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full border-2 border-primary bg-background text-primary-ink">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-3xl leading-none">Checkout</h1>
          <p className="mt-2 text-sm text-muted-foreground">Sign in to check out. Your cart is saved to your account.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/login?next=/checkout" className={buttonVariants({ variant: "primary" })}>
              Sign in
            </Link>
            <Link href="/cart" className={buttonVariants({ variant: "outline" })}>
              Back to cart
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (error && !cart && !payment) {
    return (
      <main className="container-page py-14 sm:py-20">
        <div className="mx-auto max-w-lg rounded-[var(--radius-panel)] border border-border bg-surface-1 p-8 text-center">
          <h1 className="font-display text-3xl leading-none">Checkout</h1>
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => window.location.reload()} className={buttonVariants({ variant: "primary" })}>
              Try again
            </button>
            <Link href="/cart" className={buttonVariants({ variant: "outline" })}>
              Back to cart
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // Payment step (online orders only) — the order is created and awaiting card confirmation.
  if (payment) {
    const due = Number(payment.order.total);
    return (
      <main className="container-page py-8 sm:py-10">
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
          <Link href="/cart" className="hover:text-foreground">
            Cart
          </Link>
          <span className="mx-1.5">/</span>
          <span className="text-foreground">Checkout</span>
        </nav>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-display text-4xl leading-none tracking-tight sm:text-5xl">Complete payment</h1>
          <p className="font-mono text-sm text-muted-foreground">Order {payment.order.order_number}</p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
            <p className="rounded-[var(--radius-card)] border border-success/40 bg-success-soft px-3 py-2.5 text-sm font-medium text-success">
              Order <strong>{payment.order.order_number}</strong> is created — complete payment of{" "}
              <strong>{formatBDT(due)}</strong> to confirm it.
            </p>
            <div className="mt-4">
              {payment.payment?.provider === "stripe" && payment.payment.clientSecret ? (
                <StripePaymentForm
                  publishableKey={payment.payment.publishableKey}
                  clientSecret={payment.payment.clientSecret}
                  orderId={payment.order.id}
                />
              ) : (
                <div className="rounded-[var(--radius-card)] border border-border p-4">
                  <p className="font-semibold">Confirm payment</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Card payments are not configured on this deployment. Confirm to place the order.
                  </p>
                  <Button onClick={confirmMock} disabled={confirming} size="lg" className="mt-3">
                    {confirming ? "Confirming…" : `Confirm payment of ${formatBDT(due)}`}
                  </Button>
                </div>
              )}
            </div>
            {error ? (
              <p role="alert" className="mt-4 rounded-[var(--radius-card)] border border-destructive/40 bg-destructive-soft px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </section>

          <aside className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
            <h2 className="font-display text-2xl leading-none">Order summary</h2>
            <dl className="mt-4 flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="price text-base">{formatBDT(payment.order.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  Delivery ({ZONE_LABEL[(payment.order.delivery_zone as DeliveryZone) ?? "inside_dhaka"]})
                </dt>
                <dd className="font-semibold">{formatBDT(payment.order.delivery_fee)}</dd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-3">
                <dt className="font-semibold">Amount due</dt>
                <dd className="price text-2xl">{formatBDT(due)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Payments are encrypted and processed securely by Stripe. Do not close this page while paying.
            </p>
            <Link href={`/orders/${payment.order.id}`} className="mt-3 block text-center text-sm font-medium text-primary-ink underline underline-offset-4">
              View order
            </Link>
          </aside>
        </div>
      </main>
    );
  }

  return (
    <main className="container-page py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <Link href="/cart" className="hover:text-foreground">
          Cart
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-foreground">Checkout</span>
      </nav>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl leading-none tracking-tight sm:text-5xl">Checkout</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {itemCount > 0 ? `${itemCount} item${itemCount === 1 ? "" : "s"} · Secure checkout` : "Review your order"}
          </p>
        </div>
        <ol className="flex items-center gap-2 text-xs font-semibold text-muted-foreground" aria-label="Checkout steps">
          <li>1. Cart</li>
          <li aria-hidden="true">→</li>
          <li className="text-primary-ink">2. Delivery &amp; payment</li>
        </ol>
      </div>

      {!cart ? (
        <p role="status" className="mt-8 text-sm text-muted-foreground">
          Loading checkout…
        </p>
      ) : cart.items.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 px-6 py-14 text-center">
          <h2 className="font-display text-2xl leading-none">Your cart is empty</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Add something to your cart before checking out — or let Build Advisor pick compatible parts.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/catalog" className={buttonVariants({ variant: "primary" })}>
              Browse catalog
            </Link>
            <Link href="/build-advisor" className={buttonVariants({ variant: "outline" })}>
              Build Advisor
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={placeOrder} className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start" noValidate={false}>
          <div className="flex flex-col gap-4">
            {/* Delivery address */}
            <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
              <div className="flex items-center gap-2">
                <MapPin className="size-4 text-primary-ink" aria-hidden="true" />
                <h2 className="font-display text-2xl leading-none">Delivery address</h2>
              </div>
              <fieldset className="mt-4">
                <legend className="sr-only">Choose a delivery address</legend>
                {addresses.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {addresses.map((a) => (
                      <label
                        key={a.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-[var(--radius-card)] border p-3 text-sm transition-colors",
                          !useNew && selectedId === a.id ? "border-primary bg-primary-soft/40" : "border-border hover:bg-accent/40",
                        )}
                      >
                        <input
                          type="radio"
                          name="address"
                          value={a.id}
                          checked={!useNew && selectedId === a.id}
                          onChange={() => {
                            setSelectedId(a.id);
                            setUseNew(false);
                            setZone(inferZone(a));
                          }}
                          className="mt-1 accent-[var(--primary)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <strong>{a.full_name}</strong>
                            <span className="text-muted-foreground">{a.phone}</span>
                            {a.is_default ? (
                              <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary-ink">Default</span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-muted-foreground">
                            {a.street}, {a.city}
                            {a.district ? `, ${a.district}` : ""}
                            {a.postal_code ? ` ${a.postal_code}` : ""}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                ) : null}
                <label
                  className={cn(
                    "mt-2 flex cursor-pointer items-center gap-3 rounded-[var(--radius-card)] border p-3 text-sm font-medium transition-colors",
                    useNew ? "border-primary bg-primary-soft/40" : "border-border hover:bg-accent/40",
                  )}
                >
                  <input
                    type="radio"
                    name="address"
                    checked={useNew}
                    onChange={() => setUseNew(true)}
                    className="accent-[var(--primary)]"
                  />
                  Use a new address
                </label>
              </fieldset>

              {useNew ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Full name
                    <input
                      required
                      name="fullName"
                      autoComplete="name"
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="e.g. Arif Hossain"
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Phone
                    <input
                      required
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="01XXXXXXXXX"
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
                    Street address
                    <input
                      required
                      name="street"
                      autoComplete="street-address"
                      value={form.street}
                      onChange={(e) => setForm({ ...form, street: e.target.value })}
                      placeholder="House, road, area"
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    City / area
                    <input
                      required
                      name="city"
                      autoComplete="address-level2"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="e.g. Dhanmondi, Dhaka"
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    District
                    <select
                      name="district"
                      value={form.district}
                      onChange={(e) => {
                        const district = e.target.value;
                        setForm({ ...form, district });
                        if (district === "Other district") return;
                        setZone(district === "Dhaka" ? "inside_dhaka" : "outside_dhaka");
                      }}
                      className="field"
                    >
                      {DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
                    Postal code (optional)
                    <input
                      name="postalCode"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      value={form.postalCode}
                      onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                      placeholder="e.g. 1209"
                      className="field"
                    />
                  </label>
                </div>
              ) : null}
            </section>

            {/* Delivery area */}
            <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
              <div className="flex items-center gap-2">
                <Truck className="size-4 text-primary-ink" aria-hidden="true" />
                <h2 className="font-display text-2xl leading-none">Delivery area</h2>
              </div>
              <fieldset className="mt-4">
                <legend className="sr-only">Delivery area</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(ZONE_FEE) as DeliveryZone[]).map((z) => (
                    <label
                      key={z}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-card)] border p-3.5 text-sm transition-colors",
                        zone === z ? "border-primary bg-primary-soft/40" : "border-border hover:bg-accent/40",
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="deliveryZone"
                          value={z}
                          checked={zone === z}
                          onChange={() => setZone(z)}
                          className="accent-[var(--primary)]"
                        />
                        <span className="font-semibold">{ZONE_LABEL[z]}</span>
                      </span>
                      <span className="price text-base">{formatBDT(ZONE_FEE[z])}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="mt-2 text-xs text-muted-foreground">
                ৳80 inside Dhaka city, ৳130 anywhere else in Bangladesh. We pick the area from your address — change it if
                needed.
              </p>
            </section>

            {/* Payment method */}
            <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
              <div className="flex items-center gap-2">
                <CreditCard className="size-4 text-primary-ink" aria-hidden="true" />
                <h2 className="font-display text-2xl leading-none">Payment method</h2>
              </div>
              <fieldset className="mt-4">
                <legend className="sr-only">Payment method</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-[var(--radius-card)] border p-3.5 text-sm transition-colors",
                      paymentMethod === "cod" ? "border-primary bg-primary-soft/40" : "border-border hover:bg-accent/40",
                    )}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="cod"
                      checked={paymentMethod === "cod"}
                      onChange={() => setPaymentMethod("cod")}
                      className="mt-1 accent-[var(--primary)]"
                    />
                    <span>
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Banknote className="size-4 text-primary-ink" aria-hidden="true" /> Cash on Delivery
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                        Pay {formatBDT(total)} in cash when your order arrives.
                      </span>
                    </span>
                  </label>
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-[var(--radius-card)] border p-3.5 text-sm transition-colors",
                      paymentMethod === "online" ? "border-primary bg-primary-soft/40" : "border-border hover:bg-accent/40",
                    )}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="online"
                      checked={paymentMethod === "online"}
                      onChange={() => setPaymentMethod("online")}
                      className="mt-1 accent-[var(--primary)]"
                    />
                    <span>
                      <span className="flex items-center gap-1.5 font-semibold">
                        <CreditCard className="size-4 text-primary-ink" aria-hidden="true" /> Pay online (Card)
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                        Secure card payment via Stripe on the next step.
                      </span>
                    </span>
                  </label>
                </div>
              </fieldset>
              <p className="mt-2 text-xs text-muted-foreground">
                {paymentMethod === "cod"
                  ? "Keep the exact amount ready for the delivery rider. You can also pay online if you prefer."
                  : "Payments are encrypted and processed by Stripe. Your order is created first, then you enter card details."}
              </p>
            </section>
          </div>

          {/* Summary */}
          <aside className="flex flex-col gap-3 lg:sticky lg:top-[calc(var(--site-header-h)+20px)]">
            <div className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
              <h2 className="font-display text-2xl leading-none">Order summary</h2>
              <ul className="mt-4 flex max-h-64 flex-col gap-2 overflow-y-auto pr-1 text-sm">
                {cart.items.map((i) => (
                  <li key={i.cart_item_id} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      <span className="line-clamp-2">{i.name}</span>
                      <span className="text-xs text-muted-foreground">Qty {i.quantity}</span>
                    </span>
                    <span className="price shrink-0 text-sm">{formatBDT(Number(i.price) * i.quantity)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-4 flex flex-col gap-2 border-t border-border pt-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="price text-base">{formatBDT(subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Delivery ({ZONE_LABEL[zone]})</dt>
                  <dd className="font-semibold text-foreground">{formatBDT(deliveryFee)}</dd>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-3">
                  <dt className="font-semibold">Total</dt>
                  <dd className="price text-2xl">{formatBDT(total)}</dd>
                </div>
              </dl>

              {error ? (
                <p role="alert" className="mt-3 rounded-[var(--radius-card)] border border-destructive/40 bg-destructive-soft px-3 py-2 text-sm font-medium text-destructive">
                  {error}
                </p>
              ) : null}

              <Button
                type="submit"
                size="lg"
                className="mt-4 w-full"
                disabled={submitting || (!useNew && !selectedId)}
              >
                {submitting
                  ? "Placing order…"
                  : paymentMethod === "cod"
                    ? `Place order · Cash on Delivery`
                    : `Continue to payment · ${formatBDT(total)}`}
              </Button>
              <p className="mt-2 text-center text-xs text-muted-foreground">
                {paymentMethod === "cod"
                  ? `Pay ${formatBDT(total)} in cash on delivery.`
                  : `You will pay ${formatBDT(total)} securely via Stripe.`}
              </p>
              <Link href="/cart" className="mt-3 block text-center text-sm font-medium text-primary-ink underline underline-offset-4">
                Back to cart
              </Link>
            </div>

            <ul className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-4 text-xs leading-relaxed text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <Truck className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                Inside Dhaka ৳80 · Outside Dhaka ৳130. Delivered across Bangladesh.
              </li>
              <li className="flex items-start gap-2.5">
                <Banknote className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                Cash on Delivery available — pay when your order arrives.
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                Card payments are encrypted and processed securely by Stripe.
              </li>
            </ul>
          </aside>
        </form>
      )}
    </main>
  );
}
