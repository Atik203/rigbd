"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";

export default function SellerApplyPage() {
  const [form, setForm] = useState({ shopName: "", phone: "", location: "", description: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiClient("/api/v1/seller/apply", {
        method: "POST",
        body: JSON.stringify({ ...form, location: form.location || undefined, description: form.description || undefined }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Application failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col justify-center px-4 py-16">
      <h1 className="text-3xl font-bold">Open a shop on RigBd</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Tell us about your tech shop. An admin reviews every application before
        selling is enabled.
      </p>
      {done ? (
        <p className="mt-6 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
          Application received — status: pending review. We will enable selling
          once an admin approves it.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
          <label className="text-sm">
            Shop name
            <input required value={form.shopName} onChange={(e) => setForm({ ...form, shopName: e.target.value })} className="mt-1 w-full rounded-md border bg-background px-3 py-2" placeholder="e.g. TechCore Components" />
          </label>
          <label className="text-sm">
            Phone
            <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded-md border bg-background px-3 py-2" placeholder="+8801…" />
          </label>
          <label className="text-sm">
            Location (optional)
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="mt-1 w-full rounded-md border bg-background px-3 py-2" placeholder="Dhaka, Bangladesh" />
          </label>
          <label className="text-sm">
            About your shop (optional)
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 min-h-24 w-full rounded-md border bg-background px-3 py-2" />
          </label>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={busy} size="lg">
            {busy ? "Submitting…" : "Apply to become a seller"}
          </Button>
        </form>
      )}
    </main>
  );
}
