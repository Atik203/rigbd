"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Search, ShieldCheck, UserPlus } from "lucide-react";

import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminNotice,
  AdminPageHeader,
  AdminPanel,
  StatusPill,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { apiClient, getSession, type SessionUser } from "@/lib/api";
import type { AdminUser, TeamRole } from "@/lib/admin-types";
import { formatDhakaDate } from "@/lib/offers";
import { cn } from "@/lib/utils";

type TeamRoleOption = Exclude<TeamRole, "customer">;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export default function AdminUsersPage() {
  const [me, setMe] = useState<SessionUser | null>(null);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<"team" | "customers">("team");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<{ name: string; email: string; password: string; role: TeamRoleOption }>({
    name: "",
    email: "",
    password: "",
    role: "staff",
  });
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const session = await getSession();
        if (cancelled) return;
        setMe(session);
        if (!session || session.role !== "admin") {
          setDenied(true);
          setUsers([]);
          return;
        }
        const data = await apiClient<{ items: AdminUser[] }>("/api/v1/admin/users");
        if (!cancelled) {
          setUsers(data.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load team accounts");
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reloadKey]);

  const team = useMemo(() => (users ?? []).filter((u) => u.role !== "customer"), [users]);
  const customers = useMemo(() => (users ?? []).filter((u) => u.role === "customer"), [users]);

  const visible = useMemo(() => {
    const list = tab === "team" ? team : customers;
    const term = query.trim().toLowerCase();
    if (!term) return list;
    return list.filter((u) => u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term));
  }, [tab, team, customers, query]);

  async function createUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreating(true);
    setFormError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ user: AdminUser }>("/api/v1/admin/users", {
        method: "POST",
        body: JSON.stringify({ ...form, email: form.email.trim().toLowerCase() }),
      });
      const createdAt = { ...data.user, phone: data.user.phone ?? null };
      setUsers((prev) => [createdAt, ...(prev ?? [])]);
      setNotice(`Account created for ${data.user.email} (${data.user.role}). Share the password securely — they can sign in now.`);
      setForm({ name: "", email: "", password: "", role: form.role });
      setTab("team");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setCreating(false);
    }
  }

  async function updateUser(user: AdminUser, patch: { role?: TeamRole; isActive?: boolean }) {
    setBusyId(user.id);
    setRowError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ user: AdminUser }>(`/api/v1/admin/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setUsers((prev) => (prev ? prev.map((u) => (u.id === user.id ? { ...u, ...data.user } : u)) : prev));
      setNotice(
        patch.isActive !== undefined
          ? `${user.name} is now ${data.user.is_active ? "active" : "deactivated"}.`
          : `${user.name} is now ${data.user.role}.`,
      );
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Could not update account");
    } finally {
      setBusyId(null);
    }
  }

  async function submitReset(e: FormEvent<HTMLFormElement>, user: AdminUser) {
    e.preventDefault();
    if (resetPassword.length < 8) {
      setRowError("Password must be at least 8 characters.");
      return;
    }
    setBusyId(user.id);
    setRowError(null);
    setNotice(null);
    try {
      await apiClient(`/api/v1/admin/users/${user.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ password: resetPassword }),
      });
      setResetFor(null);
      setResetPassword("");
      setNotice(`Password updated for ${user.email}.`);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Could not reset password");
    } finally {
      setBusyId(null);
    }
  }

  const loading = users === null && !error;

  return (
    <>
      <AdminPageHeader
        title="Team & roles"
        description="Create and manage RigBd team accounts. Staff handle order fulfilment, managers also run catalog and merchandising, admins manage team access."
      />

      {denied ? (
        <AdminEmpty
          title="Admins only"
          description="Only admin accounts can view or change team roles. Ask an admin if you need access."
        />
      ) : (
        <>
          {error ? (
            <div className="mb-4">
              <AdminError message={error} onRetry={() => { setError(null); setUsers(null); setReloadKey((k) => k + 1); }} />
            </div>
          ) : null}
          {loading ? <AdminLoading label="Loading team accounts." /> : null}

          {notice ? (
            <div className="mb-4">
              <AdminNotice>{notice}</AdminNotice>
            </div>
          ) : null}
          {rowError ? (
            <div className="mb-4">
              <AdminError message={rowError} />
            </div>
          ) : null}

          {!loading && !denied ? (
            <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
              <AdminPanel className="p-4 sm:p-5">
                <h2 className="flex items-center gap-2 font-display text-xl leading-none">
                  <UserPlus className="size-4 text-primary-ink" aria-hidden="true" /> Add team member
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  Choose a role and set a temporary password. You can change the role or deactivate the account at any time.
                </p>
                <form onSubmit={createUser} className="mt-4 flex flex-col gap-3">
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Full name
                    <input
                      required
                      minLength={2}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Farhana Akter"
                      autoComplete="off"
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Work email
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="name@rigbd.com"
                      autoComplete="off"
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Temporary password
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      className="field"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Role
                    <select
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value as TeamRoleOption })}
                      className="field"
                    >
                      <option value="staff">Staff — orders &amp; fulfilment</option>
                      <option value="manager">Manager — catalog, offers &amp; orders</option>
                      <option value="admin">Admin — full access + team</option>
                    </select>
                  </label>
                  <div aria-live="polite">
                    {formError ? <p role="alert" className="mb-2 text-xs font-medium text-destructive">{formError}</p> : null}
                  </div>
                  <Button type="submit" disabled={creating}>
                    {creating ? "Creating account…" : "Create account"}
                  </Button>
                </form>
                <div className="mt-4 rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-3 text-xs leading-relaxed text-muted-foreground">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <ShieldCheck className="size-3.5 text-primary-ink" aria-hidden="true" /> Role capabilities
                  </p>
                  <ul className="mt-2 flex list-disc flex-col gap-1 pl-4">
                    <li><span className="font-medium text-foreground">Staff</span> — fulfilment queue only.</li>
                    <li><span className="font-medium text-foreground">Manager</span> — products, offers, banners and orders.</li>
                    <li><span className="font-medium text-foreground">Admin</span> — everything, including team &amp; roles.</li>
                  </ul>
                </div>
              </AdminPanel>

              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="flex gap-1.5" role="tablist" aria-label="Account type">
                    {(
                      [
                        { id: "team", label: `Team (${team.length})` },
                        { id: "customers", label: `Customers (${customers.length})` },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        onClick={() => setTab(t.id)}
                        className={cn(
                          "inline-flex h-9 items-center rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors",
                          tab === t.id
                            ? "border-primary bg-primary-soft text-primary-ink"
                            : "border-border bg-surface-1 text-muted-foreground hover:bg-accent hover:text-foreground",
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <label className="relative ml-auto w-full sm:w-60">
                    <span className="sr-only">Search accounts</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search name or email…"
                      className="field h-9 w-full pl-9"
                    />
                  </label>
                </div>

                {visible.length === 0 ? (
                  <AdminEmpty
                    title={tab === "team" ? "No team accounts matched" : "No customers matched"}
                    description={
                      query
                        ? "Try a different name or email."
                        : tab === "team"
                          ? "Create the first staff or manager account with the form."
                          : "Customer accounts appear here after they register."
                    }
                  />
                ) : (
                  <AdminPanel className="overflow-hidden">
                    <ul className="divide-y divide-border">
                      {visible.map((u) => {
                        const isSelf = u.id === me?.id;
                        const busy = busyId === u.id;
                        return (
                          <li key={u.id} className="flex flex-col gap-3 px-4 py-3.5">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft font-mono text-xs font-bold text-primary-ink" aria-hidden="true">
                                {initials(u.name) || "RB"}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                                  {u.name}
                                  {isSelf ? <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">You</span> : null}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {u.email}
                                  {u.phone ? ` · ${u.phone}` : ""} · joined {formatDhakaDate(u.created_at)}
                                </p>
                              </div>

                              {tab === "team" ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <label htmlFor={`role-${u.id}`} className="sr-only">
                                    Role for {u.name}
                                  </label>
                                  <select
                                    id={`role-${u.id}`}
                                    value={u.role}
                                    disabled={isSelf || busy}
                                    onChange={(e) => void updateUser(u, { role: e.target.value as TeamRole })}
                                    className="field h-9 w-28 text-sm disabled:opacity-60"
                                  >
                                    <option value="staff">Staff</option>
                                    <option value="manager">Manager</option>
                                    <option value="admin">Admin</option>
                                  </select>
                                  <StatusPill tone={u.is_active ? "success" : "neutral"}>{u.is_active ? "Active" : "Inactive"}</StatusPill>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isSelf || busy}
                                    onClick={() => void updateUser(u, { isActive: !u.is_active })}
                                  >
                                    {u.is_active ? "Deactivate" : "Activate"}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => {
                                      setResetFor(resetFor === u.id ? null : u.id);
                                      setResetPassword("");
                                      setRowError(null);
                                    }}
                                  >
                                    Reset password
                                  </Button>
                                </div>
                              ) : (
                                <StatusPill tone="neutral">Customer</StatusPill>
                              )}
                            </div>

                            {tab === "team" && resetFor === u.id ? (
                              <form
                                onSubmit={(e) => void submitReset(e, u)}
                                className="flex w-full flex-col gap-2 rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-3 sm:flex-row sm:items-end"
                              >
                                <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
                                  New password for {u.name} (min 8 characters)
                                  <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={resetPassword}
                                    onChange={(e) => setResetPassword(e.target.value)}
                                    autoComplete="new-password"
                                    className="field"
                                  />
                                </label>
                                <div className="flex gap-2">
                                  <Button type="submit" size="sm" disabled={busy}>
                                    {busy ? "Saving…" : "Save password"}
                                  </Button>
                                  <Button type="button" size="sm" variant="ghost" onClick={() => setResetFor(null)}>
                                    Cancel
                                  </Button>
                                </div>
                              </form>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </AdminPanel>
                )}
              </div>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
