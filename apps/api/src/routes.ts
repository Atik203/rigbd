import {
  addressSchema,
  bannerCreateSchema,
  bannerUpdateSchema,
  loginSchema,
  paginationQuerySchema,
  registerSchema,
  reviewSchema,
  intentSchema,
  slugify,
  type ApiResult,
} from "@rigbd/shared";
import type { Express, NextFunction, Request, Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";

import { AUTH_COOKIE, type AuthRequest, clearAuthCookie, hashPassword, requireAuth, requireRole, setAuthCookie, signToken, verifyPassword } from "./auth";
import {
  computeCatalogFacets,
  matchesSpecFilters,
  parseSpecFilters,
  type FacetRow,
} from "./catalog-facets";
import { getDb } from "./db";
import { requestIdOf } from "./http";
import { recordOrderEvent } from "./order-events";
import {
  canReturnAction,
  defaultReturnRefund,
  isFullyRefunded,
  refundExceeds,
  refundableRemaining,
  RETURN_TRANSITIONS,
  roundBdt,
} from "./orders-helpers";
import {
  cancelStripePaymentIntent,
  confirmOrderPaid,
  createPaymentIntent,
  paymentMode,
  refundStripeAmount,
  refundStripePayment,
  resumeOrCreatePaymentIntent,
  syncStripePayment,
} from "./payments";
import { randomUUID } from "node:crypto";

import jwt from "jsonwebtoken";

import { getIntentProvider, PROMPT_VERSION } from "./ai/provider";
import { buildInvoicePdf } from "./invoice";
import { buildPC } from "./builds/builder";
import {
  allSelectedParts,
  candidateCompatibility,
  CATEGORY_LABELS,
  checkBuildDetailed,
  COMPONENT_CATEGORIES,
  describePart,
  isMultiCategory,
  listCategory,
  MAX_MULTI,
  requiredCategories,
  SLOT_ORDER,
  totalOf,
  validateBuild,
  withPrimaryPart,
  type BuildParts,
  type PartProduct,
} from "./builds/rigcheck";
import { getJwtSecret } from "./env";
import {
  buildGoogleAuthUrl,
  createOAuthNonce,
  exchangeGoogleCode,
  fetchGoogleProfile,
  GOOGLE_STATE_COOKIE,
  googleOAuthConfigured,
  googleRedirectUri,
  googleWebOrigin,
  sanitizeNextPath,
  signOAuthState,
  verifyOAuthState,
  type GoogleProfile,
} from "./google-oauth";

// Rate limiters for the Wave 2A return/refund/staff-order endpoints. They run
// before auth so the authorization lookup is covered too, and are keyed by the
// client IP (index.ts sets `trust proxy` = 1 for the Vercel proxy).
const ipRateKey = (req: Request) => ipKeyGenerator(req.ip ?? "127.0.0.1");

/** Customer return requests: 20 per 10 minutes per client IP. */
const returnRequestLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: ipRateKey,
  message: {
    ok: false,
    error: { code: "RATE_LIMITED", message: "Too many return requests. Please wait a few minutes and try again." },
  },
});

/** Team order/returns/refund/notes endpoints: 120 requests per minute per client IP. */
const teamOrderActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: ipRateKey,
  message: {
    ok: false,
    error: { code: "RATE_LIMITED", message: "Too many requests. Please slow down and try again shortly." },
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbRow = Record<string, any>;

type Handler = (req: AuthRequest, res: Response) => Promise<void>;

function wrap(fn: Handler) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req as AuthRequest, res).catch(next);
  };
}

function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ ok: true, data } satisfies ApiResult<T>);
}

function fail(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ ok: false, error: { code, message } } satisfies ApiResult<never>);
}

/**
 * Let Vercel's CDN absorb bot/traffic bursts on public GET responses (s-maxage +
 * stale-while-revalidate). Next's Data Cache is the first layer for SSR reads;
 * this protects direct API and browser/proxy hits. Do NOT use on user-specific
 * or authenticated routes.
 */
function cachePublic(res: Response, sMaxAge: number, staleWhileRevalidate = sMaxAge * 4): void {
  res.setHeader("Cache-Control", `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${staleWhileRevalidate}`);
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  return schema.parse(body);
}

/** Normalise a date-ish string to ISO; empty / missing becomes null. */
function toIsoOrNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null || value.trim() === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function registerRoutes(app: Express): void {
  const sql = getDb();

  // Public product projection with *effective* deal pricing: an expired deal
  // (deal_ends_at in the past) hides compare_at_price everywhere.
  const productPublicColumns = sql`
    p.id, p.seller_id, p.category_id, p.name, p.slug, p.brand, p.description, p.price,
    case when p.compare_at_price is not null and p.compare_at_price > p.price
              and (p.deal_ends_at is null or p.deal_ends_at > now())
         then p.compare_at_price else null end as compare_at_price,
    p.stock, p.image_urls, p.specs, p.is_active, p.approval_status,
    p.rating_avg, p.rating_count, p.created_at, p.updated_at,
    case when p.compare_at_price is not null and p.compare_at_price > p.price
              and (p.deal_ends_at is null or p.deal_ends_at > now())
         then p.deal_ends_at else null end as deal_ends_at`;
  const activeDealWhere = sql`p.compare_at_price is not null and p.compare_at_price > p.price
    and (p.deal_ends_at is null or p.deal_ends_at > now())`;

  function httpError(status: number, code: string, message: string): Error {
    return Object.assign(new Error(message), { statusCode: status, code });
  }

  function isTeamMember(role: string | undefined): boolean {
    return role === "admin" || role === "manager" || role === "staff";
  }

  type OrderLoadOptions = { events?: boolean; includeInternal?: boolean };

  /**
   * Hydrate one or many orders in a fixed number of queries (no per-order or
   * per-shipment fan-out): sub_orders + items, optional dated events (customer
   * only unless includeInternal), return requests and the refund ledger.
   */
  async function decorateOrders(orders: DbRow[], opts: OrderLoadOptions = {}): Promise<DbRow[]> {
    if (!orders.length) return [];
    const ids = orders.map((o) => String(o.id));
    const wantEvents = opts.events !== false;
    const [subs, items, events, returns, refunds] = (await Promise.all([
      sql`select so.*, s.shop_name as seller_shop_name from sub_orders so left join sellers s on s.id = so.seller_id
          where so.order_id in ${sql(ids)} order by so.created_at asc`,
      sql`select * from order_items where order_id in ${sql(ids)} order by created_at asc`,
      wantEvents
        ? opts.includeInternal
          ? sql`select id, order_id, type, message, visibility, actor_role, metadata, created_at from order_events
                where order_id in ${sql(ids)} order by created_at asc, id asc`
          : sql`select id, order_id, type, message, visibility, actor_role, metadata, created_at from order_events
                where order_id in ${sql(ids)} and visibility = 'customer' order by created_at asc, id asc`
        : Promise.resolve([] as DbRow[]),
      sql`select r.id, r.order_id, r.order_item_id, r.quantity, r.reason, r.status, r.staff_note, r.refund_amount,
                 r.created_at, r.updated_at, r.resolved_at, oi.name_snapshot as item_name, oi.price_snapshot as item_price
          from return_requests r left join order_items oi on oi.id = r.order_item_id
          where r.order_id in ${sql(ids)} order by r.created_at desc`,
      sql`select id, order_id, order_item_id, return_request_id, amount, reason, provider, provider_refund_id, created_at
          from refunds where order_id in ${sql(ids)} order by created_at desc`,
    ])) as unknown as [DbRow[], DbRow[], DbRow[], DbRow[], DbRow[]];

    const group = (rows: DbRow[], key: string) => {
      const map = new Map<string, DbRow[]>();
      for (const row of rows) {
        const k = String(row[key]);
        const list = map.get(k);
        if (list) list.push(row);
        else map.set(k, [row]);
      }
      return map;
    };
    const itemsBySub = group(items, "sub_order_id");
    for (const sub of subs) sub.items = itemsBySub.get(String(sub.id)) ?? [];
    const subsByOrder = group(subs, "order_id");
    const eventsByOrder = group(events, "order_id");
    const returnsByOrder = group(returns, "order_id");
    const refundsByOrder = group(refunds, "order_id");
    return orders.map((order) => {
      const oid = String(order.id);
      const orderRefunds = refundsByOrder.get(oid) ?? [];
      const refundTotal = roundBdt(orderRefunds.reduce((sum, r) => sum + Number(r.amount ?? 0), 0));
      return {
        ...order,
        sub_orders: subsByOrder.get(oid) ?? [],
        ...(wantEvents ? { events: eventsByOrder.get(oid) ?? [] } : {}),
        returns: returnsByOrder.get(oid) ?? [],
        refunds: orderRefunds,
        refund_total: refundTotal,
        refundable_remaining: refundableRemaining(Number(order.total ?? 0), refundTotal),
      };
    });
  }

  async function loadOrder(id: string, opts: OrderLoadOptions = {}): Promise<DbRow | null> {
    const [order] = (await sql`select * from orders where id = ${id}`) as unknown as DbRow[];
    if (!order) return null;
    const [decorated] = await decorateOrders([order], { events: opts.events ?? true, includeInternal: opts.includeInternal ?? false });
    return decorated ?? null;
  }

  // ------------------------------------------------------------ auth
  app.post("/api/v1/auth/register", wrap(async (req, res) => {
    const input = parse(registerSchema, req.body);
    const existing = await sql`select id from users where email = ${input.email}`;
    if (existing.length) return fail(res, 409, "EMAIL_TAKEN", "An account with this email already exists");
    const passwordHash = await hashPassword(input.password);
    const [user] = await sql`
      insert into users (name, email, password_hash, role)
      values (${input.name}, ${input.email}, ${passwordHash}, 'customer')
      returning id, name, email, role`;
    const token = signToken(user as never);
    setAuthCookie(res, token);
    ok(res, { user }, 201);
  }));

  app.post("/api/v1/auth/login", wrap(async (req, res) => {
    const input = parse(loginSchema, req.body);
    const [user] = await sql`select * from users where email = ${input.email}`;
    if (!user || !user.is_active || !user.password_hash || !(await verifyPassword(input.password, user.password_hash))) {
      return fail(res, 401, "INVALID_CREDENTIALS", "Invalid email or password. If you signed up with Google, use Continue with Google.");
    }
    const pub = { id: user.id, name: user.name, email: user.email, role: user.role };
    setAuthCookie(res, signToken(pub as never));
    ok(res, { user: pub });
  }));

  // ---- Google OAuth 2.0 (Authorization Code flow) ----
  // Both routes are reached through the web origin's /api/* rewrite, so the
  // state cookie and the httpOnly session cookie live on the web origin.
  function oauthLoginRedirect(res: Response, errorCode?: string): void {
    const target = new URL(`${googleWebOrigin()}/login`);
    if (errorCode) target.searchParams.set("error", errorCode);
    res.redirect(302, target.toString());
  }

  function readRequestCookie(req: Request, name: string): string | null {
    const raw = req.headers.cookie;
    if (!raw) return null;
    for (const part of raw.split(";")) {
      const [k, ...v] = part.trim().split("=");
      if (k === name) {
        try {
          return decodeURIComponent(v.join("="));
        } catch {
          return v.join("=");
        }
      }
    }
    return null;
  }

  app.get("/api/v1/auth/google/start", wrap(async (req, res) => {
    if (!googleOAuthConfigured()) return oauthLoginRedirect(res, "google_unavailable");
    const clientId = process.env.GOOGLE_CLIENT_ID!;
    const next = sanitizeNextPath(typeof req.query.next === "string" ? req.query.next : undefined);
    const nonce = createOAuthNonce();
    const state = signOAuthState({ nonce, next });
    res.cookie(GOOGLE_STATE_COOKIE, nonce, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/v1/auth/google",
      maxAge: 10 * 60 * 1000,
    });
    res.redirect(
      302,
      buildGoogleAuthUrl({
        state,
        redirectUri: googleRedirectUri(),
        clientId,
        loginHint: typeof req.query.login_hint === "string" ? req.query.login_hint.slice(0, 120) : undefined,
      }),
    );
  }));

  app.get("/api/v1/auth/google/callback", wrap(async (req, res) => {
    res.clearCookie(GOOGLE_STATE_COOKIE, { path: "/api/v1/auth/google" });
    const providerError = typeof req.query.error === "string" ? req.query.error : null;
    if (providerError) {
      return oauthLoginRedirect(res, providerError === "access_denied" ? "google_denied" : "google_failed");
    }
    if (!googleOAuthConfigured()) return oauthLoginRedirect(res, "google_unavailable");
    const clientId = process.env.GOOGLE_CLIENT_ID!;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET!;

    const state = verifyOAuthState(req.query.state);
    const cookieNonce = readRequestCookie(req, GOOGLE_STATE_COOKIE);
    if (!state || !cookieNonce || cookieNonce !== state.nonce) {
      return oauthLoginRedirect(res, "google_state");
    }
    const code = typeof req.query.code === "string" ? req.query.code : "";
    if (!code) return oauthLoginRedirect(res, "google_failed");

    let profile: GoogleProfile;
    try {
      const { accessToken } = await exchangeGoogleCode({ code, redirectUri: googleRedirectUri(), clientId, clientSecret });
      profile = await fetchGoogleProfile(accessToken);
    } catch (err) {
      console.error("[oauth/google] token exchange failed:", (err as Error).message.slice(0, 200));
      return oauthLoginRedirect(res, "google_exchange");
    }
    if (!profile.emailVerified) return oauthLoginRedirect(res, "google_unverified");

    try {
      let user: DbRow | undefined;
      const [byGoogle] = (await sql`select * from users where google_id = ${profile.sub}`) as unknown as DbRow[];
      if (byGoogle) user = byGoogle;

      if (!user) {
        const [byEmail] = (await sql`select * from users where lower(email) = ${profile.email}`) as unknown as DbRow[];
        if (byEmail) {
          // Never silently take over an account already linked to a different Google identity.
          if (byEmail.google_id && byEmail.google_id !== profile.sub) return oauthLoginRedirect(res, "google_conflict");
          const [linked] = (await sql`
            update users set
              google_id = ${profile.sub},
              avatar_url = coalesce(avatar_url, ${profile.picture}),
              updated_at = now()
            where id = ${byEmail.id}
            returning *`) as unknown as DbRow[];
          user = linked;
        } else {
          const displayName = profile.name ?? profile.email.split("@")[0].slice(0, 120);
          const [created] = (await sql`
            insert into users (name, email, password_hash, role, google_id, avatar_url)
            values (${displayName}, ${profile.email}, null, 'customer', ${profile.sub}, ${profile.picture})
            on conflict (email) do nothing
            returning *`) as unknown as DbRow[];
          if (created) {
            user = created;
          } else {
            // Concurrent registration with the same email — re-read and link safely.
            const [existing] = (await sql`select * from users where lower(email) = ${profile.email}`) as unknown as DbRow[];
            if (!existing || (existing.google_id && existing.google_id !== profile.sub)) return oauthLoginRedirect(res, "google_conflict");
            const [linked] = (await sql`
              update users set
                google_id = coalesce(google_id, ${profile.sub}),
                avatar_url = coalesce(avatar_url, ${profile.picture}),
                updated_at = now()
              where id = ${existing.id}
              returning *`) as unknown as DbRow[];
            user = linked;
          }
        }
      }

      if (!user) return oauthLoginRedirect(res, "google_failed");
      if (user.is_active !== true) return oauthLoginRedirect(res, "google_disabled");

      const pub = { id: user.id, name: user.name, email: user.email, role: user.role };
      setAuthCookie(res, signToken(pub as never));
      res.redirect(302, `${googleWebOrigin()}${state.next}`);
    } catch (err) {
      console.error("[oauth/google] account error:", (err as Error).message.slice(0, 200));
      return oauthLoginRedirect(res, "google_failed");
    }
  }));

  app.post("/api/v1/auth/logout", wrap(async (_req, res) => {
    clearAuthCookie(res);
    ok(res, { loggedOut: true });
  }));

  // Public session probe: always 200, avoids noisy 401s in the browser console.
  app.get("/api/v1/auth/session", wrap(async (req, res) => {
    const userId = optionalUserId(req);
    if (!userId) return ok(res, { user: null });
    const [user] = await sql`select id, name, email, role, avatar_url from users where id = ${userId} and is_active = true`;
    ok(res, { user: user ?? null });
  }));

  app.get("/api/v1/auth/me", requireAuth, wrap(async (req, res) => {
    const [user] = await sql`
      select id, name, email, phone, role, avatar_url, is_active, created_at
      from users where id = ${req.user!.id}`;
    if (!user) return fail(res, 404, "NOT_FOUND", "User not found");
    const [seller] = await sql`select * from sellers where user_id = ${req.user!.id}`;
    ok(res, { user, seller: seller ?? null });
  }));

  // ------------------------------------------------------------ profile + addresses
  app.patch("/api/v1/users/me", requireAuth, wrap(async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().min(6).max(24).nullable().optional(),
      avatarUrl: z.string().url().nullable().optional(),
    });
    const input = parse(schema, req.body);
    const [cur] = await sql`select * from users where id = ${req.user!.id}`;
    const [user] = await sql`
      update users set
        name = ${input.name ?? cur.name},
        phone = ${input.phone !== undefined ? input.phone : cur.phone},
        avatar_url = ${input.avatarUrl !== undefined ? input.avatarUrl : cur.avatar_url}
      where id = ${req.user!.id}
      returning id, name, email, phone, role, avatar_url, is_active, created_at`;
    ok(res, { user });
  }));

  app.get("/api/v1/users/me/addresses", requireAuth, wrap(async (req, res) => {
    const rows = await sql`select * from addresses where user_id = ${req.user!.id} order by is_default desc, created_at desc`;
    ok(res, { addresses: rows });
  }));

  app.post("/api/v1/users/me/addresses", requireAuth, wrap(async (req, res) => {
    const input = parse(addressSchema, req.body);
    const [row] = await sql.begin(async (tx) => {
      if (input.isDefault) await tx`update addresses set is_default = false where user_id = ${req.user!.id}`;
      return tx`
        insert into addresses (user_id, label, full_name, phone, street, city, district, postal_code, is_default)
        values (${req.user!.id}, ${input.label ?? null}, ${input.fullName}, ${input.phone}, ${input.street}, ${input.city}, ${input.district ?? null}, ${input.postalCode ?? null}, ${input.isDefault ?? false})
        returning *`;
    });
    ok(res, { address: row }, 201);
  }));

  app.patch("/api/v1/users/me/addresses/:id", requireAuth, wrap(async (req, res) => {
    const input = parse(addressSchema.partial(), req.body);
    const [cur] = await sql`select * from addresses where id = ${req.params.id} and user_id = ${req.user!.id}`;
    if (!cur) return fail(res, 404, "NOT_FOUND", "Address not found");
    const [row] = await sql.begin(async (tx) => {
      if (input.isDefault) await tx`update addresses set is_default = false where user_id = ${req.user!.id} and id <> ${cur.id}`;
      return tx`
        update addresses set
          label = ${input.label !== undefined ? input.label : cur.label},
          full_name = ${input.fullName ?? cur.full_name},
          phone = ${input.phone ?? cur.phone},
          street = ${input.street ?? cur.street},
          city = ${input.city ?? cur.city},
          district = ${input.district !== undefined ? input.district : cur.district},
          postal_code = ${input.postalCode !== undefined ? input.postalCode : cur.postal_code},
          is_default = ${input.isDefault ?? cur.is_default}
        where id = ${cur.id} returning *`;
    });
    ok(res, { address: row });
  }));

  app.delete("/api/v1/users/me/addresses/:id", requireAuth, wrap(async (req, res) => {
    const rows = await sql`delete from addresses where id = ${req.params.id} and user_id = ${req.user!.id} returning id`;
    if (!rows.length) return fail(res, 404, "NOT_FOUND", "Address not found");
    ok(res, { deleted: true });
  }));

  // ------------------------------------------------------------ catalog
  app.get("/api/v1/categories", wrap(async (_req, res) => {
    const rows = await sql`select * from categories order by sort_order asc, name asc`;
    cachePublic(res, 300, 900);
    ok(res, { categories: rows });
  }));

  app.get("/api/v1/products", wrap(async (req, res) => {
    const pg = paginationQuerySchema.parse(req.query);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category : "";
    const brand = typeof req.query.brand === "string" ? req.query.brand : "";
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const minRating = req.query.minRating ? Number(req.query.minRating) : null;
    const inStock = req.query.inStock === "1" || req.query.inStock === "true";
    const onSale =
      req.query.deal === "1" ||
      req.query.deal === "true" ||
      req.query.onSale === "1" ||
      req.query.onSale === "true";
    const sortKey = typeof req.query.sort === "string" ? req.query.sort : "featured";

    let where = sql`where p.is_active = true and p.approval_status = 'approved'`;
    if (q) {
      const pat = `%${q.replace(/[%_]/g, "\\$&")}%`;
      where = sql`${where} and (p.name ilike ${pat} or p.brand ilike ${pat} or p.description ilike ${pat})`;
    }
    // Resolve the category slug for config-driven `spec.<key>` filters (only when needed).
    let categorySlug: string | null = null;
    if (category && Object.keys(req.query).some((key) => key.startsWith("spec."))) {
      const [categoryRow] = (await sql`
        select slug from categories where slug = ${category} or id::text = ${category} limit 1`) as unknown as Array<{ slug: string }>;
      categorySlug = categoryRow?.slug ?? null;
    }
    if (category) where = sql`${where} and (c.slug = ${category} or p.category_id::text = ${category})`;
    if (brand) {
      const brandList = [
        ...new Set(
          brand
            .split(",")
            .map((b) => b.trim().toLowerCase())
            .filter((b) => b !== ""),
        ),
      ];
      if (brandList.length) where = sql`${where} and lower(p.brand) in ${sql(brandList)}`;
    }
    if (minPrice !== null && Number.isFinite(minPrice)) where = sql`${where} and p.price >= ${minPrice}`;
    if (maxPrice !== null && Number.isFinite(maxPrice)) where = sql`${where} and p.price <= ${maxPrice}`;
    if (minRating !== null && Number.isFinite(minRating)) where = sql`${where} and p.rating_avg >= ${minRating}`;
    if (inStock) where = sql`${where} and p.stock > 0`;
    if (onSale) where = sql`${where} and ${activeDealWhere}`;

    // `spec.<key>` filters are config-driven per category and ignored without one.
    const specFilters = parseSpecFilters(categorySlug, req.query);
    if (categorySlug && Object.keys(specFilters).length > 0) {
      const specRows = (await sql`
        select p.id, p.specs from products p join categories c on c.id = p.category_id
        where p.is_active = true and p.approval_status = 'approved' and c.slug = ${categorySlug}`) as unknown as Array<{
          id: string;
          specs: Record<string, unknown> | null;
        }>;
      const specIds = specRows
        .filter((row) => matchesSpecFilters(row.specs ?? {}, categorySlug, specFilters))
        .map((row) => row.id);
      where = specIds.length
        ? sql`${where} and p.id in ${sql(specIds)}`
        : sql`${where} and false`;
    }

    // Deterministic tie-breakers (p.id) keep offset pagination stable for the catalog and sitemap.
    let order = sql`order by p.rating_count desc, p.rating_avg desc, p.created_at desc, p.id asc`;
    if (sortKey === "price-asc") order = sql`order by p.price asc, p.id asc`;
    else if (sortKey === "price-desc") order = sql`order by p.price desc, p.id asc`;
    else if (sortKey === "rating") order = sql`order by p.rating_avg desc, p.rating_count desc, p.id asc`;
    else if (sortKey === "newest") order = sql`order by p.created_at desc, p.id asc`;
    else if (sortKey === "discount")
      order = sql`order by case when p.compare_at_price > p.price and (p.deal_ends_at is null or p.deal_ends_at > now()) then (p.compare_at_price - p.price) / p.compare_at_price else 0 end desc, p.rating_count desc, p.id asc`;

    const offset = (pg.page - 1) * pg.pageSize;
    const items = await sql`
      select ${productPublicColumns}, c.name as category_name, c.slug as category_slug, s.shop_name as seller_shop_name
      from products p
      join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      ${where} ${order}
      limit ${pg.pageSize} offset ${offset}`;
    const [{ total }] = await sql`
      select count(*)::int as total from products p
      join categories c on c.id = p.category_id ${where}`;
    cachePublic(res, 60, 300);
    ok(res, { items, total, page: pg.page, pageSize: pg.pageSize });
  }));

  // Lightweight product index for /sitemap.xml — one invocation instead of paging the catalog.
  // Registered before /api/v1/products/:slug so "sitemap" is never parsed as a slug.
  app.get("/api/v1/products/sitemap", wrap(async (_req, res) => {
    const rows = (await sql`
      select slug, coalesce(updated_at, created_at) as updated_at
      from products
      where is_active = true and approval_status = 'approved'
      order by created_at desc, id asc`) as unknown as Array<{ slug: string; updated_at: string | Date | null }>;
    cachePublic(res, 600, 1800);
    ok(res, { products: rows });
  }));

  // Public catalog facet counts (disjunctive). Scope is active+approved + category + q;
  // every other filter is applied in memory so each group ignores its own selection.
  app.get("/api/v1/catalog/facets", wrap(async (req, res) => {
    // Set before any return so unknown-category empty payloads are cacheable too.
    cachePublic(res, 60, 300);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const categoryParam = typeof req.query.category === "string" ? req.query.category.trim() : "";

    let cat: { id: string; slug: string; name: string } | null = null;
    if (categoryParam) {
      const [found] = (await sql`
        select id, slug, name from categories where slug = ${categoryParam} or id::text = ${categoryParam} limit 1`) as unknown as Array<{
          id: string;
          slug: string;
          name: string;
        }>;
      if (!found) {
        // Unknown category: graceful empty facet payload.
        return ok(res, computeCatalogFacets({
          rows: [],
          category: null,
          filters: { brands: [], minPrice: null, maxPrice: null, minRating: null, inStock: false, onOffer: false, spec: {} },
        }));
      }
      cat = found;
    }
    const categorySlug = cat ? cat.slug : null;

    const brand = typeof req.query.brand === "string" ? req.query.brand : "";
    const brands = brand
      .split(",")
      .map((b) => b.trim())
      .filter((b) => b !== "");

    const readNumber = (value: unknown): number | null => {
      if (typeof value !== "string" || value.trim() === "") return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    };
    const minPrice = readNumber(req.query.minPrice);
    const maxPrice = readNumber(req.query.maxPrice);
    const minRating = readNumber(req.query.minRating);
    const inStock = req.query.inStock === "1" || req.query.inStock === "true";
    const onOffer =
      req.query.deal === "1" ||
      req.query.deal === "true" ||
      req.query.onSale === "1" ||
      req.query.onSale === "true";
    const spec = parseSpecFilters(categorySlug, req.query);

    let where = sql`where p.is_active = true and p.approval_status = 'approved'`;
    if (cat) where = sql`${where} and c.slug = ${cat.slug}`;
    if (q) {
      const pat = `%${q.replace(/[%_]/g, "\\$&")}%`;
      where = sql`${where} and (p.name ilike ${pat} or p.brand ilike ${pat} or p.description ilike ${pat})`;
    }

    const rawRows = (await sql`
      select p.id, p.brand, p.price::float8 as price, p.compare_at_price::float8 as compare_at_price,
             p.deal_ends_at, p.stock, p.rating_avg::float8 as rating_avg, p.specs
      from products p join categories c on c.id = p.category_id
      ${where}`) as unknown as Array<{
        id: string;
        brand: string | null;
        price: number;
        compare_at_price: number | null;
        deal_ends_at: string | Date | null;
        stock: number;
        rating_avg: number;
        specs: Record<string, unknown> | null;
      }>;
    const rows: FacetRow[] = rawRows.map((row) => ({
      id: row.id,
      brand: row.brand,
      price: Number(row.price),
      compareAtPrice: row.compare_at_price === null ? null : Number(row.compare_at_price),
      dealEndsAt: row.deal_ends_at ?? null,
      stock: Number(row.stock),
      ratingAvg: Number(row.rating_avg ?? 0),
      specs: row.specs ?? {},
    }));

    ok(res, computeCatalogFacets({
      rows,
      category: cat ? { slug: cat.slug, name: cat.name } : null,
      filters: { brands, minPrice, maxPrice, minRating, inStock, onOffer, spec },
    }));
  }));

  app.get("/api/v1/brands", wrap(async (_req, res) => {
    const rows = await sql`
      select brand, count(*)::int as products_count from products
      where is_active = true and approval_status = 'approved' and brand is not null and brand <> ''
      group by brand order by products_count desc, brand asc limit 200`;
    cachePublic(res, 300, 900);
    ok(res, { brands: rows });
  }));

  // Header search suggestions: products + matching categories + matching brands.
  app.get("/api/v1/search/suggest", wrap(async (req, res) => {
    cachePublic(res, 30, 120);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (q.length < 2) return ok(res, { products: [], categories: [], brands: [] });
    const pat = `%${q.replace(/[%_]/g, "\\$&")}%`;
    const products = await sql`
      select p.id, p.name, p.slug, p.brand, p.price, p.stock, p.image_urls,
             c.name as category_name, c.slug as category_slug,
             case when p.compare_at_price is not null and p.compare_at_price > p.price
                       and (p.deal_ends_at is null or p.deal_ends_at > now())
                  then p.compare_at_price else null end as compare_at_price
      from products p join categories c on c.id = p.category_id
      where p.is_active = true and p.approval_status = 'approved'
        and (p.name ilike ${pat} or p.brand ilike ${pat})
      order by p.rating_count desc, p.rating_avg desc
      limit 6`;
    const categories = await sql`
      select id, name, slug from categories
      where name ilike ${pat} or slug ilike ${pat}
      order by sort_order asc limit 4`;
    const brands = await sql`
      select brand, count(*)::int as products_count from products
      where is_active = true and approval_status = 'approved' and brand ilike ${pat}
      group by brand order by products_count desc, brand asc limit 4`;
    ok(res, { products, categories, brands });
  }));

  // Active banners for chrome (top strip, etc.). Optional placement filter.
  app.get("/api/v1/banners", wrap(async (req, res) => {
    const placement = typeof req.query.placement === "string" ? req.query.placement : "";
    const live = sql`is_active = true and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())`;
    const banners = placement
      ? await sql`
          select id, placement, badge, title, subtitle, image_url, cta_label, cta_href,
                 secondary_cta_label, secondary_cta_href, theme, sort_order
          from banners where ${live} and placement = ${placement}
          order by sort_order asc, created_at asc`
      : await sql`
          select id, placement, badge, title, subtitle, image_url, cta_label, cta_href,
                 secondary_cta_label, secondary_cta_href, theme, sort_order
          from banners where ${live}
          order by placement asc, sort_order asc, created_at asc`;
    cachePublic(res, 60, 300);
    ok(res, { banners });
  }));

  // Home merchandising payload: active banners (hero/promo/top strip) + live deals.
  app.get("/api/v1/merchandising/home", wrap(async (_req, res) => {
    const banners = await sql`
      select id, placement, badge, title, subtitle, image_url, cta_label, cta_href,
             secondary_cta_label, secondary_cta_href, theme, sort_order
      from banners
      where is_active = true
        and (starts_at is null or starts_at <= now())
        and (ends_at is null or ends_at > now())
      order by placement asc, sort_order asc, created_at asc`;
    const deals = await sql`
      select ${productPublicColumns}, c.name as category_name, c.slug as category_slug,
             s.shop_name as seller_shop_name
      from products p
      join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      where p.is_active = true and p.approval_status = 'approved' and ${activeDealWhere}
      order by (p.compare_at_price - p.price) / p.compare_at_price desc, p.rating_count desc
      limit 10`;
    const [{ products: totalProducts }] = await sql`
      select count(*)::int as products from products
      where is_active = true and approval_status = 'approved'`;
    const [{ categories: totalCategories }] = await sql`select count(*)::int as categories from categories`;
    cachePublic(res, 60, 300);
    ok(res, { banners, deals, counts: { products: totalProducts, categories: totalCategories } });
  }));

  app.get("/api/v1/products/:slug", wrap(async (req, res) => {
    const [product] = await sql`
      select ${productPublicColumns}, c.name as category_name, c.slug as category_slug,
             s.shop_name as seller_shop_name, s.slug as seller_slug, s.location as seller_location
      from products p
      join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      where p.slug = ${req.params.slug} and p.is_active = true and p.approval_status = 'approved'`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    const reviews = await sql`
      select r.id, r.rating, r.comment, r.created_at, u.name as reviewer_name
      from reviews r join users u on u.id = r.user_id
      where r.product_id = ${product.id} order by r.created_at desc limit 50`;
    const distRows = (await sql`
      select rating, count(*)::int as count from reviews
      where product_id = ${product.id} group by rating`) as unknown as Array<{ rating: number; count: number }>;
    const distribution: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
    let total = 0;
    for (const row of distRows) {
      distribution[String(row.rating)] = row.count;
      total += row.count;
    }
    cachePublic(res, 60, 300);
    ok(res, { product, reviews, review_summary: { total, distribution } });
  }));

  app.post("/api/v1/products/:id/reviews", requireAuth, wrap(async (req, res) => {
    const input = parse(reviewSchema, req.body);
    const [product] = await sql`select id from products where id = ${req.params.id} and is_active = true and approval_status = 'approved'`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    // Verified-purchase gate: only a customer with a delivered, non-refunded shipment can review.
    const [bought] = await sql`
      select oi.id
      from order_items oi
      join orders o on o.id = oi.order_id
      join sub_orders so on so.id = oi.sub_order_id
      where oi.product_id = ${req.params.id}
        and o.user_id = ${req.user!.id}
        and so.status = 'delivered'
        and o.payment_status <> 'refunded'
      order by oi.created_at desc
      limit 1`;
    if (!bought) {
      return fail(res, 403, "PURCHASE_REQUIRED", "Only customers with a delivered order for this product can write a review.");
    }
    const [existing] = await sql`
      select id from reviews where product_id = ${req.params.id} and user_id = ${req.user!.id} limit 1`;
    if (existing) return fail(res, 409, "REVIEW_EXISTS", "You have already reviewed this product.");
    try {
      const [review] = await sql.begin(async (tx) => {
        const inserted = await tx`
          insert into reviews (product_id, user_id, order_item_id, rating, comment)
          values (${req.params.id}, ${req.user!.id}, ${bought.id}, ${input.rating}, ${input.comment ?? null})
          returning *`;
        await tx`
          update products set
            rating_avg = (select coalesce(avg(rating), 0) from reviews where product_id = ${req.params.id}),
            rating_count = (select count(*)::int from reviews where product_id = ${req.params.id})
          where id = ${req.params.id}`;
        return inserted;
      });
      ok(res, { review }, 201);
    } catch (err) {
      // Unique (product_id, user_id) index closes the race between two parallel submissions.
      if ((err as { code?: string }).code === "23505") {
        return fail(res, 409, "REVIEW_EXISTS", "You have already reviewed this product.");
      }
      throw err;
    }
  }));

  // ------------------------------------------------------------ admin: team & roles
  // RigBd is single-vendor: internal team accounts replace external sellers.
  const TEAM_ROLE_VALUES = ["staff", "manager", "admin"] as const;
  const ASSIGNABLE_ROLES = ["customer", "staff", "manager", "admin"] as const;

  app.get("/api/v1/admin/users", requireRole("admin"), wrap(async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const role = typeof req.query.role === "string" ? req.query.role : "";
    let where = sql`where true`;
    if (role) where = sql`${where} and role = ${role}`;
    if (q) {
      const pat = `%${q.replace(/[%_]/g, "\\$&")}%`;
      where = sql`${where} and (name ilike ${pat} or email ilike ${pat})`;
    }
    const rows = await sql`
      select id, name, email, phone, role, is_active, created_at
      from users ${where}
      order by (role = 'customer') asc, role asc, created_at desc
      limit 200`;
    ok(res, { items: rows });
  }));

  app.post("/api/v1/admin/users", requireRole("admin"), wrap(async (req, res) => {
    const input = parse(
      z.object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().toLowerCase().email(),
        password: z.string().min(8).max(128),
        role: z.enum(TEAM_ROLE_VALUES),
      }),
      req.body,
    );
    const existing = await sql`select id from users where email = ${input.email}`;
    if (existing.length) return fail(res, 409, "EMAIL_TAKEN", "An account with this email already exists");
    const passwordHash = await hashPassword(input.password);
    const [user] = await sql`
      insert into users (name, email, password_hash, role)
      values (${input.name}, ${input.email}, ${passwordHash}, ${input.role})
      returning id, name, email, role, is_active, created_at`;
    ok(res, { user }, 201);
  }));

  app.patch("/api/v1/admin/users/:id", requireRole("admin"), wrap(async (req, res) => {
    const input = parse(
      z
        .object({
          role: z.enum(ASSIGNABLE_ROLES).optional(),
          isActive: z.boolean().optional(),
        })
        .refine((v) => v.role !== undefined || v.isActive !== undefined, { message: "role or isActive is required" }),
      req.body,
    );
    const [target] = (await sql`select id, name, email, role, is_active, created_at from users where id = ${req.params.id}`) as unknown as DbRow[];
    if (!target) return fail(res, 404, "NOT_FOUND", "User not found");
    const nextRole = input.role ?? String(target.role);
    const nextActive = input.isActive ?? Boolean(target.is_active);
    if (String(target.id) === req.user!.id && (nextRole !== target.role || !nextActive)) {
      return fail(res, 409, "SELF_CHANGE", "You cannot change your own role or deactivate your own account");
    }
    if (target.role === "admin" && target.is_active && (nextRole !== "admin" || !nextActive)) {
      const [{ total }] = (await sql`select count(*)::int as total from users where role = 'admin' and is_active = true`) as unknown as Array<{ total: number }>;
      if (Number(total) <= 1) return fail(res, 409, "LAST_ADMIN", "At least one active admin account is required");
    }
    const [user] = await sql`
      update users set role = ${nextRole}, is_active = ${nextActive}
      where id = ${target.id}
      returning id, name, email, role, is_active, created_at`;
    ok(res, { user });
  }));

  app.post("/api/v1/admin/users/:id/reset-password", requireRole("admin"), wrap(async (req, res) => {
    const input = parse(z.object({ password: z.string().min(8).max(128) }), req.body);
    const [target] = await sql`select id from users where id = ${req.params.id}`;
    if (!target) return fail(res, 404, "NOT_FOUND", "User not found");
    const passwordHash = await hashPassword(input.password);
    await sql`update users set password_hash = ${passwordHash} where id = ${target.id}`;
    ok(res, { reset: true });
  }));

  // ------------------------------------------------------------ admin: catalog
  app.get("/api/v1/admin/products", requireRole("admin", "manager"), wrap(async (req, res) => {
    const approval = typeof req.query.approval === "string" ? req.query.approval : "";
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const hasOffer = req.query.offer === "1" || req.query.offer === "true";
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 100) || 100));
    let where = sql`where true`;
    if (approval) where = sql`${where} and p.approval_status = ${approval}`;
    if (hasOffer) where = sql`${where} and p.compare_at_price is not null`;
    if (q) {
      const pat = `%${q.replace(/[%_]/g, "\\$&")}%`;
      where = sql`${where} and (p.name ilike ${pat} or p.brand ilike ${pat} or p.slug ilike ${pat})`;
    }
    const rows = await sql`
      select p.*, c.name as category_name, c.slug as category_slug, s.shop_name as seller_shop_name
      from products p join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      ${where}
      order by case when p.compare_at_price is not null then 0 else 1 end, p.updated_at desc
      limit ${limit}`;
    ok(res, { items: rows });
  }));

  app.get("/api/v1/admin/products/:id", requireRole("admin", "manager"), wrap(async (req, res) => {
    const [product] = await sql`
      select p.*, c.name as category_name, c.slug as category_slug, s.shop_name as seller_shop_name
      from products p join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      where p.id = ${req.params.id}`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    ok(res, { product });
  }));

  app.patch("/api/v1/admin/products/:id", requireRole("admin", "manager"), wrap(async (req, res) => {
    const input = parse(
      z
        .object({
          approvalStatus: z.enum(["pending", "approved", "rejected"]).optional(),
          price: z.coerce.number().positive().optional(),
          compareAtPrice: z.coerce.number().positive().nullable().optional(),
          dealEndsAt: z
            .string()
            .trim()
            .max(40)
            .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Invalid offer end date")
            .nullable()
            .optional(),
        })
        .refine(
          (v) =>
            v.approvalStatus !== undefined ||
            v.price !== undefined ||
            v.compareAtPrice !== undefined ||
            v.dealEndsAt !== undefined,
          { message: "Nothing to update" },
        ),
      req.body,
    );
    const [existing] = await sql`select * from products where id = ${req.params.id}`;
    if (!existing) return fail(res, 404, "NOT_FOUND", "Product not found");
    const nextApproval = input.approvalStatus ?? existing.approval_status;
    const nextPrice = input.price ?? Number(existing.price);
    const nextCompare =
      input.compareAtPrice !== undefined
        ? input.compareAtPrice
        : existing.compare_at_price !== null
          ? Number(existing.compare_at_price)
          : null;
    let nextDealEnds: string | null =
      input.dealEndsAt !== undefined ? toIsoOrNull(input.dealEndsAt) : (existing.deal_ends_at ?? null);
    if (nextCompare !== null && nextCompare <= nextPrice) {
      return fail(res, 400, "VALIDATION_ERROR", "Regular price must be higher than the sale price");
    }
    if (nextCompare === null) nextDealEnds = null;
    const [product] = await sql`
      update products set approval_status = ${nextApproval}, price = ${nextPrice},
        compare_at_price = ${nextCompare}, deal_ends_at = ${nextDealEnds}
      where id = ${req.params.id} returning *`;
    ok(res, { product });
  }));

  // ------------------------------------------------------------ admin banners
  app.get("/api/v1/admin/banners", requireRole("admin", "manager"), wrap(async (_req, res) => {
    const banners = await sql`select * from banners order by placement asc, sort_order asc, created_at desc`;
    ok(res, { banners });
  }));

  app.post("/api/v1/admin/banners", requireRole("admin", "manager"), wrap(async (req, res) => {
    const input = parse(bannerCreateSchema, req.body);
    const startsAt = toIsoOrNull(input.startsAt);
    const endsAt = toIsoOrNull(input.endsAt);
    if (startsAt && endsAt && new Date(startsAt) > new Date(endsAt)) {
      return fail(res, 400, "VALIDATION_ERROR", "End date must be after the start date");
    }
    const [banner] = await sql`
      insert into banners (placement, badge, title, subtitle, image_url, cta_label, cta_href,
        secondary_cta_label, secondary_cta_href, theme, sort_order, is_active, starts_at, ends_at, created_by)
      values (${input.placement}, ${input.badge?.trim() || null}, ${input.title.trim()}, ${input.subtitle?.trim() || null},
        ${input.imageUrl?.trim() || null}, ${input.ctaLabel?.trim() || null}, ${input.ctaHref?.trim() || null},
        ${input.secondaryCtaLabel?.trim() || null}, ${input.secondaryCtaHref?.trim() || null}, ${input.theme},
        ${input.sortOrder}, ${input.isActive}, ${startsAt}, ${endsAt}, ${req.user!.id})
      returning *`;
    ok(res, { banner }, 201);
  }));

  app.patch("/api/v1/admin/banners/:id", requireRole("admin", "manager"), wrap(async (req, res) => {
    const input = parse(bannerUpdateSchema, req.body);
    const [existing] = await sql`select * from banners where id = ${req.params.id}`;
    if (!existing) return fail(res, 404, "NOT_FOUND", "Banner not found");
    const textOrNull = (next: string | null | undefined, current: string | null): string | null =>
      next === undefined ? current : next === null ? null : next.trim() || null;
    const placement = input.placement ?? existing.placement;
    const badge = textOrNull(input.badge, existing.badge);
    const title = input.title !== undefined ? input.title.trim() : existing.title;
    const subtitle = textOrNull(input.subtitle, existing.subtitle);
    const imageUrl = textOrNull(input.imageUrl, existing.image_url);
    const ctaLabel = textOrNull(input.ctaLabel, existing.cta_label);
    const ctaHref = textOrNull(input.ctaHref, existing.cta_href);
    const secondaryCtaLabel = textOrNull(input.secondaryCtaLabel, existing.secondary_cta_label);
    const secondaryCtaHref = textOrNull(input.secondaryCtaHref, existing.secondary_cta_href);
    const theme = input.theme ?? existing.theme;
    const sortOrder = input.sortOrder ?? existing.sort_order;
    const isActive = input.isActive ?? existing.is_active;
    const startsAt = input.startsAt !== undefined ? toIsoOrNull(input.startsAt) : existing.starts_at;
    const endsAt = input.endsAt !== undefined ? toIsoOrNull(input.endsAt) : existing.ends_at;
    if (startsAt && endsAt && new Date(startsAt) > new Date(endsAt)) {
      return fail(res, 400, "VALIDATION_ERROR", "End date must be after the start date");
    }
    const [banner] = await sql`
      update banners set placement = ${placement}, badge = ${badge}, title = ${title}, subtitle = ${subtitle},
        image_url = ${imageUrl}, cta_label = ${ctaLabel}, cta_href = ${ctaHref},
        secondary_cta_label = ${secondaryCtaLabel}, secondary_cta_href = ${secondaryCtaHref},
        theme = ${theme}, sort_order = ${sortOrder}, is_active = ${isActive},
        starts_at = ${startsAt}, ends_at = ${endsAt}
      where id = ${req.params.id} returning *`;
    ok(res, { banner });
  }));

  app.delete("/api/v1/admin/banners/:id", requireRole("admin", "manager"), wrap(async (req, res) => {
    const [banner] = await sql`delete from banners where id = ${req.params.id} returning id`;
    if (!banner) return fail(res, 404, "NOT_FOUND", "Banner not found");
    ok(res, { id: banner.id });
  }));

  app.get("/api/v1/admin/stats", requireRole("admin", "manager"), wrap(async (_req, res) => {
    const [users] = await sql`select count(*)::int as total from users`;
    const [teamUsers] = await sql`select count(*)::int as total from users where role in ('staff', 'manager', 'admin')`;
    const [products] = await sql`select count(*)::int as total from products`;
    const [pendingProducts] = await sql`select count(*)::int as total from products where approval_status = 'pending'`;
    const [liveBanners] = await sql`
      select count(*)::int as total from banners
      where is_active = true and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())`;
    const [liveDeals] = await sql`
      select count(*)::int as total from products
      where is_active = true and approval_status = 'approved' and compare_at_price is not null and compare_at_price > price
        and (deal_ends_at is null or deal_ends_at > now())`;
    const [orderStats] = await sql`
      select count(*)::int as total,
             count(*) filter (where payment_status = 'paid')::int as paid,
             coalesce(sum(total) filter (where payment_status = 'paid'), 0)::numeric as paid_revenue
      from orders`;
    ok(res, {
      users: users.total,
      team_users: teamUsers.total,
      products: products.total,
      pending_products: pendingProducts.total,
      live_banners: liveBanners.total,
      live_deals: liveDeals.total,
      orders: orderStats.total,
      paid_orders: orderStats.paid,
      paid_revenue: orderStats.paid_revenue,
    });
  }));

  // ------------------------------------------------------------ cart + checkout (Phase 2)
  async function cartFor(userId: string) {
    const items = (await sql`
      select ci.id as cart_item_id, ci.quantity, p.id as product_id, p.name, p.slug, p.price, p.stock,
             p.image_urls, p.brand, p.specs, p.seller_id, c.slug as category_slug, s.shop_name as seller_shop_name
      from cart_items ci
      join products p on p.id = ci.product_id
      join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      where ci.user_id = ${userId} and p.is_active = true and p.approval_status = 'approved'
      order by ci.created_at asc`) as unknown as DbRow[];
    const subtotal = items.reduce((sum, row) => sum + Number(row.price) * Number(row.quantity ?? 0), 0);
    // Zone-based delivery: Inside Dhaka ৳80, Outside Dhaka ৳130.
    const sellersCount = items.length ? 1 : 0;
    const deliveryZones = { insideDhaka: 80, outsideDhaka: 130 };
    const deliveryFee = subtotal === 0 ? 0 : deliveryZones.insideDhaka;
    return { items, subtotal, deliveryFee, total: subtotal + deliveryFee, sellersCount, deliveryZones };
  }

  app.get("/api/v1/cart", requireAuth, wrap(async (req, res) => {
    ok(res, { cart: await cartFor(req.user!.id) });
  }));

  app.post("/api/v1/cart/items", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).default(1) }), req.body);
    const [product] = await sql`select * from products where id = ${input.productId} and is_active = true and approval_status = 'approved'`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    const [existing] = await sql`select quantity from cart_items where user_id = ${req.user!.id} and product_id = ${input.productId}`;
    const nextQty = (existing?.quantity ?? 0) + input.quantity;
    if (nextQty > product.stock) return fail(res, 409, "INSUFFICIENT_STOCK", `Only ${product.stock} in stock`);
    const [row] = await sql`
      insert into cart_items (user_id, product_id, quantity)
      values (${req.user!.id}, ${input.productId}, ${nextQty})
      on conflict (user_id, product_id) do update set quantity = excluded.quantity, updated_at = now()
      returning *`;
    ok(res, { item: row, cart: await cartFor(req.user!.id) }, 201);
  }));

  app.patch("/api/v1/cart/items/:id", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ quantity: z.number().int().min(0) }), req.body);
    const [row] = await sql`
      select ci.*, p.stock as product_stock from cart_items ci
      join products p on p.id = ci.product_id
      where ci.id = ${req.params.id} and ci.user_id = ${req.user!.id}`;
    if (!row) return fail(res, 404, "NOT_FOUND", "Cart item not found");
    if (input.quantity === 0) {
      await sql`delete from cart_items where id = ${row.id}`;
      return ok(res, { cart: await cartFor(req.user!.id) });
    }
    if (input.quantity > row.product_stock) return fail(res, 409, "INSUFFICIENT_STOCK", `Only ${row.product_stock} in stock`);
    await sql`update cart_items set quantity = ${input.quantity}, updated_at = now() where id = ${row.id}`;
    ok(res, { cart: await cartFor(req.user!.id) });
  }));

  app.delete("/api/v1/cart/items/:id", requireAuth, wrap(async (req, res) => {
    const rows = await sql`delete from cart_items where id = ${req.params.id} and user_id = ${req.user!.id} returning id`;
    if (!rows.length) return fail(res, 404, "NOT_FOUND", "Cart item not found");
    ok(res, { cart: await cartFor(req.user!.id) });
  }));

  app.delete("/api/v1/cart", requireAuth, wrap(async (req, res) => {
    await sql`delete from cart_items where user_id = ${req.user!.id}`;
    ok(res, { cart: await cartFor(req.user!.id) });
  }));

  const checkoutSchema = z
    .object({
      addressId: z.string().uuid().optional(),
      shippingAddress: addressSchema.optional(),
      saveAddress: z.boolean().optional(),
      paymentMethod: z.enum(["online", "cod"]).optional(),
      deliveryZone: z.enum(["inside_dhaka", "outside_dhaka"]).optional(),
      /** Optional double-submit guard; prefer the `Idempotency-Key` header. */
      idempotencyKey: z.string().trim().min(8).max(120).optional(),
    })
    .refine((v) => v.addressId || v.shippingAddress, { message: "addressId or shippingAddress is required" });

  const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{8,120}$/;

  /** Replay a checkout for an idempotency key: same order, payment resumed while still payable. */
  async function respondExistingOrder(res: Response, prior: DbRow) {
    const isCodOrder = prior.payment_method === "cod" || prior.payment_provider === "cod";
    if (isCodOrder || prior.payment_status === "paid" || prior.payment_status === "refunded") {
      return ok(res, { order: await loadOrder(String(prior.id)), payment: null, replayed: true });
    }
    try {
      const result = await resumeOrCreatePaymentIntent({
        id: String(prior.id),
        orderNumber: String(prior.order_number),
        total: Number(prior.total),
        payment_ref: (prior.payment_ref as string | null) ?? null,
      });
      return ok(res, {
        order: await loadOrder(String(prior.id)),
        payment: result.alreadyPaid
          ? null
          : {
              provider: result.provider,
              paymentIntentId: result.paymentIntentId,
              clientSecret: result.clientSecret,
              publishableKey: result.publishableKey,
            },
        replayed: true,
      });
    } catch (err) {
      console.error(`[${requestIdOf(res)}] payment resume on idempotent replay failed for order ${prior.id}:`, (err as Error).message);
      return fail(res, 502, "PAYMENT_FAILED", "This order already exists, but payment could not be resumed. Open the order page to try again.");
    }
  }

  const DELIVERY_FEE = { inside_dhaka: 80, outside_dhaka: 130 } as const;

  /** Infer the delivery zone from a Bengali address when the buyer did not pick one. */
  function inferDeliveryZone(address: Record<string, unknown>): "inside_dhaka" | "outside_dhaka" {
    const hay = `${String(address.district ?? "")} ${String(address.city ?? "")}`.toLowerCase();
    return hay.includes("dhaka") ? "inside_dhaka" : "outside_dhaka";
  }

  app.post("/api/v1/checkout", requireAuth, wrap(async (req, res) => {
    const input = parse(checkoutSchema, req.body);
    const headerKey = req.header("idempotency-key")?.trim();
    const idempotencyKey = headerKey || input.idempotencyKey || null;
    if (idempotencyKey && !IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
      return fail(res, 400, "INVALID_IDEMPOTENCY_KEY", "Idempotency-Key must be 8-120 letters, digits, '-' or '_'.");
    }
    if (idempotencyKey) {
      const [prior] = (await sql`
        select * from orders where user_id = ${req.user!.id} and idempotency_key = ${idempotencyKey}`) as unknown as DbRow[];
      if (prior) return respondExistingOrder(res, prior);
    }
    let shipping: Record<string, unknown>;
    if (input.addressId) {
      const [addr] = await sql`select * from addresses where id = ${input.addressId} and user_id = ${req.user!.id}`;
      if (!addr) return fail(res, 404, "NOT_FOUND", "Address not found");
      shipping = addr as Record<string, unknown>;
    } else {
      shipping = input.shippingAddress as Record<string, unknown>;
    }
    const deliveryZone = input.deliveryZone ?? inferDeliveryZone(shipping);
    const deliveryFee = DELIVERY_FEE[deliveryZone];
    const paymentMethod = input.paymentMethod ?? "online";
    const cart = await cartFor(req.user!.id);
    if (!cart.items.length) return fail(res, 400, "EMPTY_CART", "Your cart is empty");
    const subtotal = Number(cart.subtotal);
    const total = subtotal + deliveryFee;
    for (const item of cart.items as Array<{ quantity: number; stock: number; name: string }>) {
      if (item.quantity > item.stock) {
        return fail(res, 409, "INSUFFICIENT_STOCK", `Only ${item.stock} in stock for ${item.name}`);
      }
    }
    const groups = new Map<string, typeof cart.items>();
    for (const item of cart.items) {
      const g = groups.get(item.seller_id as string) ?? [];
      g.push(item);
      groups.set(item.seller_id as string, g);
    }
    let orderNumber = "";
    for (let i = 0; i < 5; i++) {
      orderNumber = `RIG${Date.now().toString(36).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`;
      const [exists] = await sql`select id from orders where order_number = ${orderNumber}`;
      if (!exists) break;
    }
    let order: DbRow;
    try {
      order = (await sql.begin(async (tx) => {
        for (const item of cart.items as Array<{ product_id: string; quantity: number; name: string }>) {
          const [upd] = await tx`
            update products set stock = stock - ${item.quantity}
            where id = ${item.product_id} and stock >= ${item.quantity} returning id`;
          if (!upd) throw httpError(409, "INSUFFICIENT_STOCK", `Insufficient stock for ${item.name}`);
        }
        const [created] = await tx`
          insert into orders (order_number, user_id, shipping_address, subtotal, delivery_fee, total, payment_status,
                              delivery_zone, payment_method, payment_provider, idempotency_key)
          values (${orderNumber}, ${req.user!.id}, ${tx.json(shipping as never)}, ${subtotal}, ${deliveryFee}, ${total}, 'unpaid',
                  ${deliveryZone}, ${paymentMethod}, ${paymentMethod === "cod" ? "cod" : null}, ${idempotencyKey})
          returning *`;
        for (const [sellerId, gItems] of groups) {
          const [sub] = await tx`
            insert into sub_orders (order_id, seller_id, status) values (${created.id}, ${sellerId}, 'placed') returning id`;
          for (const item of gItems as DbRow[]) {
            await tx`
              insert into order_items (order_id, sub_order_id, product_id, seller_id, name_snapshot, image_snapshot, price_snapshot, specs_snapshot, quantity)
              values (${created.id}, ${sub.id}, ${item.product_id}, ${sellerId}, ${item.name},
                      ${(item.image_urls as string[] | undefined)?.[0] ?? null}, ${item.price},
                      ${tx.json((item.specs ?? {}) as never)}, ${item.quantity})`;
          }
        }
        await tx`delete from cart_items where user_id = ${req.user!.id}`;
        if (input.shippingAddress && input.saveAddress) {
          const a = input.shippingAddress;
          await tx`
            insert into addresses (user_id, label, full_name, phone, street, city, district, postal_code, is_default)
            values (${req.user!.id}, ${a.label ?? null}, ${a.fullName}, ${a.phone}, ${a.street}, ${a.city}, ${a.district ?? null}, ${a.postalCode ?? null}, false)`;
        }
        await recordOrderEvent(tx, {
          orderId: String(created.id),
          type: "placed",
          message: paymentMethod === "cod" ? "Order placed — Cash on Delivery." : "Order placed — payment pending.",
          actorId: req.user!.id,
          actorRole: req.user!.role,
          metadata: { payment_method: paymentMethod, delivery_zone: deliveryZone, total },
        });
        return created as DbRow;
      })) as DbRow;
    } catch (err) {
      // A simultaneous duplicate submit hit the unique (user_id, idempotency_key) index: replay it.
      if (idempotencyKey && (err as { code?: string }).code === "23505") {
        const [prior] = (await sql`
          select * from orders where user_id = ${req.user!.id} and idempotency_key = ${idempotencyKey}`) as unknown as DbRow[];
        if (prior) return respondExistingOrder(res, prior);
      }
      throw err;
    }
    // Cash on Delivery: no payment gateway step; the order is paid when delivered.
    if (paymentMethod === "cod") {
      return ok(res, { order: await loadOrder(String(order.id)), payment: null }, 201);
    }
    let payment;
    try {
      payment = await createPaymentIntent({ id: String(order.id), orderNumber, total });
    } catch (err) {
      console.error(`[${requestIdOf(res)}] payment intent creation failed for order ${order.id}:`, (err as Error).message);
      return fail(res, 502, "PAYMENT_FAILED", `Order ${orderNumber} was created but payment could not be started. Please try again from the order page.`);
    }
    ok(res, { order: await loadOrder(String(order.id)), payment }, 201);
  }));

  app.post("/api/v1/payments/mock/confirm", requireAuth, wrap(async (req, res) => {
    if (paymentMode() !== "mock") return fail(res, 403, "MOCK_DISABLED", "Mock payments are disabled when Stripe is configured");
    const input = parse(z.object({ orderId: z.string().uuid() }), req.body);
    const [order] = await sql`select * from orders where id = ${input.orderId}`;
    if (!order || (order.user_id !== req.user!.id && !isTeamMember(req.user!.role))) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    if (order.payment_provider === "cod") {
      return fail(res, 409, "COD_ORDER", "Cash on Delivery orders are paid when delivered, not online.");
    }
    const paid = await confirmOrderPaid(order.id);
    if (!paid) return fail(res, 409, "NOT_PAYABLE", "Order cannot be marked paid in its current state");
    ok(res, { order: await loadOrder(order.id) });
  }));

  app.get("/api/v1/orders", requireAuth, wrap(async (req, res) => {
    const rows = (await sql`
      select * from orders where user_id = ${req.user!.id} order by created_at desc limit 50`) as unknown as DbRow[];
    ok(res, { orders: await decorateOrders(rows, { events: false }) });
  }));

  app.get("/api/v1/orders/:id", requireAuth, wrap(async (req, res) => {
    const team = isTeamMember(req.user!.role);
    const order = await loadOrder(req.params.id, { events: true, includeInternal: team });
    if (!order || (order.user_id !== req.user!.id && !team)) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    ok(res, { order });
  }));

  app.post("/api/v1/orders/:id/sync-payment", requireAuth, wrap(async (req, res) => {
    const [order] = (await sql`
      select id, user_id, payment_status, payment_provider, payment_ref, total
      from orders where id = ${req.params.id}`) as unknown as DbRow[];
    if (!order || (order.user_id !== req.user!.id && !isTeamMember(req.user!.role))) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    if ((order.payment_status === "unpaid" || order.payment_status === "failed") && order.payment_provider === "stripe") {
      const [active] = (await sql`
        select 1 as ok from sub_orders where order_id = ${order.id} and status <> 'cancelled' limit 1`) as unknown as DbRow[];
      if (active) {
        await syncStripePayment({
          id: String(order.id),
          payment_ref: (order.payment_ref as string | null) ?? null,
          total: Number(order.total),
          payment_status: String(order.payment_status),
        });
      }
    }
    ok(res, { order: await loadOrder(order.id) });
  }));

  // Retry / complete payment for an unpaid online order (from the order page).
  app.post("/api/v1/orders/:id/pay", requireAuth, wrap(async (req, res) => {
    const [order] = (await sql`
      select id, user_id, order_number, total, payment_status, payment_provider, payment_method, payment_ref
      from orders where id = ${req.params.id}`) as unknown as DbRow[];
    if (!order || (order.user_id !== req.user!.id && !isTeamMember(req.user!.role))) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    if (order.payment_status === "paid") {
      return ok(res, { order: await loadOrder(order.id), payment: null });
    }
    if (order.payment_method === "cod" || order.payment_provider === "cod") {
      return fail(res, 409, "COD_ORDER", "Cash on Delivery orders are paid when your order arrives.");
    }
    if (order.payment_status !== "unpaid" && order.payment_status !== "failed") {
      return fail(res, 409, "NOT_PAYABLE", "This order can no longer be paid online.");
    }
    const [active] = (await sql`
      select 1 as ok from sub_orders where order_id = ${order.id} and status <> 'cancelled' limit 1`) as unknown as DbRow[];
    if (!active) return fail(res, 409, "ORDER_CANCELLED", "This order was cancelled and can no longer be paid.");
    const result = await resumeOrCreatePaymentIntent({
      id: String(order.id),
      orderNumber: String(order.order_number),
      total: Number(order.total),
      payment_ref: (order.payment_ref as string | null) ?? null,
    });
    ok(res, {
      order: await loadOrder(order.id),
      payment: result.alreadyPaid
        ? null
        : {
            provider: result.provider,
            paymentIntentId: result.paymentIntentId,
            clientSecret: result.clientSecret,
            publishableKey: result.publishableKey,
          },
    });
  }));

  app.get("/api/v1/orders/:id/invoice", requireAuth, wrap(async (req, res) => {
    const order = await loadOrder(req.params.id);
    if (!order || (order.user_id !== req.user!.id && !isTeamMember(req.user!.role))) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    const [buyer] = (await sql`select name, email, phone from users where id = ${order.user_id}`) as unknown as DbRow[];
    const pdf = await buildInvoicePdf(order as never, (buyer ?? {}) as never);
    const safeNumber = String(order.order_number).replace(/[^A-Za-z0-9_-]/g, "");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="RigBd-${safeNumber}.pdf"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).send(Buffer.from(pdf));
  }));

  app.post("/api/v1/orders/:id/cancel", requireAuth, wrap(async (req, res) => {
    const existing = await loadOrder(req.params.id);
    if (!existing || (existing.user_id !== req.user!.id && !isTeamMember(req.user!.role))) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    const subs = existing.sub_orders as DbRow[];
    if (!subs.every((s) => ["placed", "confirmed"].includes(String(s.status)))) {
      return fail(res, 409, "TOO_LATE_TO_CANCEL", "Orders already packed/shipped cannot be cancelled");
    }
    // Refund a paid Stripe order before cancelling; abort if Stripe rejects it.
    if (existing.payment_status === "paid" && existing.payment_provider === "stripe") {
      try {
        await refundStripePayment((existing.payment_ref as string | null) ?? null);
      } catch (err) {
        console.error(`[${requestIdOf(res)}] refund failed for order ${existing.id}:`, (err as Error).message);
        return fail(res, 502, "REFUND_FAILED", "Could not refund the payment, so the order was not cancelled. Please try again.");
      }
    }
    const wasPaid = existing.payment_status === "paid";
    await sql.begin(async (tx) => {
      for (const sub of subs) {
        for (const item of sub.items as DbRow[]) {
          if (item.product_id) {
            await tx`update products set stock = stock + ${item.quantity} where id = ${item.product_id}`;
          }
        }
        await tx`update sub_orders set status = 'cancelled' where id = ${sub.id}`;
      }
      await tx`
        update orders set payment_status = case when payment_status = 'paid' then 'refunded' else payment_status end
        where id = ${existing.id}`;
      if (wasPaid) {
        // Keep the refund ledger consistent with the full Stripe/COD refund above.
        const provider = existing.payment_provider === "stripe" ? "stripe" : existing.payment_provider === "mock" ? "mock" : "cod_manual";
        await tx`
          insert into refunds (order_id, amount, reason, provider, created_by)
          values (${existing.id}, ${roundBdt(Number(existing.total))}, 'Order cancelled before fulfilment', ${provider}, ${req.user!.id})`;
      }
      await recordOrderEvent(tx, {
        orderId: String(existing.id),
        type: "cancelled",
        message: wasPaid
          ? "Order cancelled; payment refunded in full."
          : "Order cancelled before payment; items returned to stock.",
        actorId: req.user!.id,
        actorRole: req.user!.role,
        metadata: { refunded: wasPaid },
      });
    });
    // Make sure an unpaid online order cannot be charged after cancellation.
    if (existing.payment_status === "unpaid" && existing.payment_provider === "stripe") {
      await cancelStripePaymentIntent((existing.payment_ref as string | null) ?? null);
    }
    ok(res, { order: await loadOrder(existing.id) });
  }));

  const SUB_ORDER_FLOW: Record<string, string[]> = {
    placed: ["confirmed", "cancelled"],
    confirmed: ["packed", "cancelled"],
    packed: ["shipped"],
    shipped: ["out_for_delivery"],
    out_for_delivery: ["delivered"],
    delivered: [],
    cancelled: [],
  };

  // Internal fulfilment queue (single-vendor ops): one RigBd team across all orders.
  app.get("/api/v1/admin/fulfilment", requireRole("admin", "manager", "staff"), wrap(async (_req, res) => {
    const subs = (await sql`
      select so.*, o.order_number, o.user_id as buyer_id, o.payment_status as order_payment_status,
             o.payment_provider as order_payment_provider, o.payment_method as order_payment_method,
             o.total as order_total, o.subtotal as order_subtotal, o.delivery_fee as order_delivery_fee,
             o.delivery_zone as order_delivery_zone, o.created_at as order_created_at, o.shipping_address,
             u.email as buyer_email, u.name as buyer_name, u.phone as buyer_phone
      from sub_orders so
      join orders o on o.id = so.order_id
      join users u on u.id = o.user_id
      order by so.created_at desc limit 100`) as unknown as DbRow[];
    if (subs.length) {
      const items = (await sql`
        select * from order_items where sub_order_id in ${sql(subs.map((s) => String(s.id)))} order by created_at asc`) as unknown as DbRow[];
      const bySub = new Map<string, DbRow[]>();
      for (const item of items) {
        const key = String(item.sub_order_id);
        const list = bySub.get(key);
        if (list) list.push(item);
        else bySub.set(key, [item]);
      }
      for (const sub of subs) sub.items = bySub.get(String(sub.id)) ?? [];
    }
    ok(res, { items: subs });
  }));

  app.patch("/api/v1/admin/fulfilment/:id/status", requireRole("admin", "manager", "staff"), wrap(async (req, res) => {
    const input = parse(
      z.object({
        status: z.enum(["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"]),
        trackingCode: z.string().trim().max(120).nullable().optional(),
        courier: z.string().trim().max(120).nullable().optional(),
      }),
      req.body,
    );
    const [cur] = (await sql`
      select so.*, o.payment_status as order_payment_status, o.payment_provider as order_payment_provider
      from sub_orders so join orders o on o.id = so.order_id
      where so.id = ${req.params.id}`) as unknown as DbRow[];
    if (!cur) return fail(res, 404, "NOT_FOUND", "Fulfilment record not found");
    if (input.status !== cur.status) {
      const allowed = SUB_ORDER_FLOW[String(cur.status)] ?? [];
      if (!allowed.includes(input.status)) {
        return fail(res, 400, "INVALID_TRANSITION", `Cannot move ${cur.status} → ${input.status}`);
      }
    }
    if (
      input.status === "confirmed" &&
      cur.status === "placed" &&
      cur.order_payment_provider !== "cod" &&
      cur.order_payment_status !== "paid"
    ) {
      return fail(res, 409, "PAYMENT_PENDING", "This online order has not been paid yet — wait for payment before confirming.");
    }
    const nextTracking = input.trackingCode !== undefined ? input.trackingCode : (cur.tracking_code as string | null);
    if (input.status === "shipped" && !String(nextTracking ?? "").trim()) {
      return fail(res, 400, "TRACKING_REQUIRED", "Add a tracking code before marking as shipped");
    }
    const sub = await sql.begin(async (tx) => {
      const [updated] = await tx`
        update sub_orders set
          status = ${input.status},
          tracking_code = ${nextTracking ?? null},
          courier = ${input.courier !== undefined ? input.courier : cur.courier}
        where id = ${cur.id} returning *`;
      if (input.status === "cancelled" && cur.status !== "cancelled") {
        const items = (await tx`
          select product_id, quantity from order_items where sub_order_id = ${cur.id}`) as unknown as DbRow[];
        for (const item of items) {
          if (item.product_id) {
            await tx`update products set stock = stock + ${item.quantity} where id = ${item.product_id}`;
          }
        }
      }
      if (input.status !== cur.status) {
        const labels: Record<string, string> = {
          placed: "Order placed",
          confirmed: "Order confirmed",
          packed: "Order packed",
          shipped: "Order shipped",
          out_for_delivery: "Out for delivery",
          delivered: "Order delivered",
          cancelled: "Shipment cancelled — items returned to stock",
        };
        const trackingNote =
          input.status === "shipped" && String(nextTracking ?? "").trim()
            ? ` · ${input.courier ?? cur.courier ?? "Courier"} ${String(nextTracking).trim()}`
            : "";
        await recordOrderEvent(tx, {
          orderId: String(cur.order_id),
          type: "fulfilment",
          message: `${labels[input.status] ?? input.status}${trackingNote}`,
          actorId: req.user!.id,
          actorRole: req.user!.role,
          metadata: { sub_order_id: cur.id, from: cur.status, to: input.status, tracking_code: nextTracking ?? null },
        });
      }
      return updated;
    });
    // If every shipment is now cancelled, close the open Stripe intent so an
    // unpaid online order cannot be charged later.
    if (input.status === "cancelled" && cur.status !== "cancelled") {
      const [remainingActive] = (await sql`
        select count(*)::int as total from sub_orders
        where order_id = ${cur.order_id} and status <> 'cancelled'`) as unknown as Array<{ total: number }>;
      if (Number(remainingActive?.total ?? 0) === 0) {
        const [ord] = (await sql`
          select payment_status, payment_provider, payment_ref from orders where id = ${cur.order_id}`) as unknown as DbRow[];
        if (ord && ord.payment_status === "unpaid" && ord.payment_provider === "stripe") {
          await cancelStripePaymentIntent((ord.payment_ref as string | null) ?? null);
        }
      }
    }
    // Cash on Delivery: collect on delivery — mark the order paid when every
    // active shipment for the order has been delivered (or cancelled).
    if (input.status === "delivered" && cur.order_payment_provider === "cod" && cur.order_payment_status !== "paid") {
      const [remaining] = (await sql`
        select count(*)::int as total from sub_orders
        where order_id = ${cur.order_id} and status not in ('delivered', 'cancelled')`) as unknown as Array<{ total: number }>;
      if (Number(remaining?.total ?? 0) === 0) {
        const paid = await sql`
          update orders set payment_status = 'paid', paid_at = now()
          where id = ${cur.order_id} and payment_status = 'unpaid' returning id`;
        if (paid.length) {
          await recordOrderEvent(sql, { orderId: String(cur.order_id), type: "payment_paid", message: "Cash collected on delivery." });
        }
      }
    }
    ok(res, { sub_order: sub });
  }));

  app.get("/api/v1/admin/orders", requireRole("admin", "manager", "staff"), wrap(async (_req, res) => {
    const rows = await sql`
      select o.*, u.email as buyer_email, u.name as buyer_name
      from orders o join users u on u.id = o.user_id
      order by o.created_at desc limit 100`;
    ok(res, { items: rows });
  }));

  // ------------------------------------------------------------ Wave 2A: returns, refunds & order history
  function formatTaka(amount: number): string {
    return amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  type RefundOutcome =
    | { ok: true; refund: DbRow; fullyRefunded: boolean }
    | { ok: false; status: number; code: string; message: string };

  /**
   * Issue a full/partial refund against a paid order and record it in the
   * refunds ledger. Stripe orders call Stripe first (stable idempotency key
   * when supplied) so a provider rejection leaves the DB untouched; COD/mock
   * orders record a manual refund. Marks the order refunded only when the
   * ledger total reaches the order total.
   */
  async function performRefund(args: {
    order: DbRow;
    amount: number;
    reason: string;
    orderItemId?: string | null;
    returnRequestId?: string | null;
    actorId: string;
    actorRole: string;
    idempotencyKey?: string;
    requestId: string;
  }): Promise<RefundOutcome> {
    const orderId = String(args.order.id);
    const [{ refunded }] = (await sql`
      select coalesce(sum(amount), 0)::float as refunded from refunds where order_id = ${orderId}`) as unknown as Array<{ refunded: number }>;
    const total = Number(args.order.total);
    const remaining = refundableRemaining(total, Number(refunded));
    const amount = roundBdt(args.amount);
    if (!(amount > 0)) {
      return { ok: false, status: 400, code: "INVALID_AMOUNT", message: "Refund amount must be greater than zero." };
    }
    if (remaining <= 0) {
      return { ok: false, status: 409, code: "ALREADY_REFUNDED", message: "This order has already been fully refunded." };
    }
    if (refundExceeds(amount, total, Number(refunded))) {
      return {
        ok: false,
        status: 409,
        code: "REFUND_EXCEEDS_TOTAL",
        message: `Refund exceeds the remaining refundable amount (৳${formatTaka(remaining)}).`,
      };
    }
    if (args.order.payment_status !== "paid") {
      return { ok: false, status: 409, code: "NOT_PAID", message: "Only paid orders can be refunded." };
    }
    const isStripe = args.order.payment_provider === "stripe";
    const provider = isStripe ? "stripe" : args.order.payment_provider === "mock" ? "mock" : "cod_manual";
    let providerRefundId: string | null = null;
    if (isStripe) {
      try {
        providerRefundId = await refundStripeAmount((args.order.payment_ref as string | null) ?? null, amount, args.idempotencyKey);
      } catch (err) {
        console.error(`[${args.requestId}] Stripe refund failed for order ${orderId}:`, (err as Error).message);
        return { ok: false, status: 502, code: "REFUND_FAILED", message: "The payment provider rejected the refund. No changes were made." };
      }
    }
    const fullyRefunded = isFullyRefunded(total, roundBdt(Number(refunded) + amount));
    try {
      const refund = await sql.begin(async (tx) => {
        const [row] = await tx`
          insert into refunds (order_id, order_item_id, return_request_id, amount, reason, provider, provider_refund_id, created_by)
          values (${orderId}, ${args.orderItemId ?? null}, ${args.returnRequestId ?? null}, ${amount}, ${args.reason}, ${provider}, ${providerRefundId}, ${args.actorId})
          returning *`;
        if (fullyRefunded) {
          await tx`update orders set payment_status = 'refunded' where id = ${orderId} and payment_status = 'paid'`;
        }
        await recordOrderEvent(tx, {
          orderId,
          type: "refund",
          message: fullyRefunded
            ? `Refund of ৳${formatTaka(amount)} issued — this order is now fully refunded.`
            : `Partial refund of ৳${formatTaka(amount)} issued.`,
          actorId: args.actorId,
          actorRole: args.actorRole,
          metadata: { amount, refund_id: String(row.id), provider, fully_refunded: fullyRefunded, reason: args.reason },
        });
        return row as DbRow;
      });
      return { ok: true, refund, fullyRefunded };
    } catch (err) {
      // The provider refund went through but the ledger write failed: tell the
      // operator explicitly instead of inviting a double refund on retry.
      console.error(`[${args.requestId}] refund ledger write failed for order ${orderId}:`, (err as Error).message);
      return {
        ok: false,
        status: 500,
        code: "REFUND_LEDGER_FAILED",
        message: "The refund was sent to the provider but could not be recorded. Check the payment provider dashboard before retrying.",
      };
    }
  }

  // Customer requests a return for a delivered item.
  app.post("/api/v1/orders/:id/returns", returnRequestLimiter, requireAuth, wrap(async (req, res) => {
    const input = parse(
      z.object({
        orderItemId: z.string().uuid(),
        quantity: z.number().int().min(1).max(50),
        reason: z.string().trim().min(5).max(500),
      }),
      req.body,
    );
    const [order] = (await sql`select * from orders where id = ${req.params.id}`) as unknown as DbRow[];
    if (!order || order.user_id !== req.user!.id) return fail(res, 404, "NOT_FOUND", "Order not found");
    const [item] = (await sql`
      select oi.*, so.status as sub_status
      from order_items oi join sub_orders so on so.id = oi.sub_order_id
      where oi.id = ${input.orderItemId} and oi.order_id = ${order.id}`) as unknown as DbRow[];
    if (!item) return fail(res, 404, "NOT_FOUND", "Order item not found");
    if (String(item.sub_status) !== "delivered") {
      return fail(res, 409, "NOT_DELIVERED", "Returns can be requested once this item has been delivered.");
    }
    const [openRequest] = (await sql`
      select id from return_requests
      where order_item_id = ${input.orderItemId} and status in ('requested', 'approved', 'received') limit 1`) as unknown as DbRow[];
    if (openRequest) {
      return fail(res, 409, "RETURN_EXISTS", "A return request for this item is already in progress.");
    }
    const [{ already }] = (await sql`
      select coalesce(sum(quantity), 0)::int as already from return_requests
      where order_item_id = ${input.orderItemId} and status in ('requested', 'approved', 'received', 'refunded')`) as unknown as Array<{ already: number }>;
    const remainingQty = Number(item.quantity) - Number(already);
    if (remainingQty <= 0) {
      return fail(res, 409, "RETURN_LIMIT", "Every unit of this item has already been returned or is in progress.");
    }
    if (input.quantity > remainingQty) {
      return fail(res, 409, "RETURN_LIMIT", `You can return at most ${remainingQty} of this item.`);
    }
    try {
      const request = await sql.begin(async (tx) => {
        const [created] = await tx`
          insert into return_requests (order_id, order_item_id, user_id, quantity, reason, status)
          values (${order.id}, ${input.orderItemId}, ${req.user!.id}, ${input.quantity}, ${input.reason}, 'requested')
          returning *`;
        await recordOrderEvent(tx, {
          orderId: String(order.id),
          type: "return_requested",
          message: `Return requested for ${String(item.name_snapshot)} (qty ${input.quantity}).`,
          actorId: req.user!.id,
          actorRole: req.user!.role,
          metadata: { return_id: String(created.id), order_item_id: input.orderItemId, quantity: input.quantity },
        });
        return created as DbRow;
      });
      ok(res, { return_request: request }, 201);
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        return fail(res, 409, "RETURN_EXISTS", "A return request for this item is already in progress.");
      }
      throw err;
    }
  }));

  // Staff queue of return requests.
  app.get("/api/v1/admin/returns", teamOrderActionLimiter, requireRole("admin", "manager", "staff"), wrap(async (req, res) => {
    const allowed = ["requested", "approved", "rejected", "received", "refunded", "cancelled"];
    const status = typeof req.query.status === "string" && allowed.includes(req.query.status) ? req.query.status : null;
    const base = sql`
      select rr.*, o.order_number, o.user_id as buyer_id, o.payment_status as order_payment_status,
             o.payment_provider as order_payment_provider, o.total as order_total,
             u.name as buyer_name, u.email as buyer_email,
             oi.name_snapshot as item_name, oi.price_snapshot as item_price, oi.quantity as item_quantity
      from return_requests rr
      join orders o on o.id = rr.order_id
      join users u on u.id = rr.user_id
      join order_items oi on oi.id = rr.order_item_id`;
    const rows = status
      ? ((await sql`${base} where rr.status = ${status} order by rr.created_at desc limit 100`) as unknown as DbRow[])
      : ((await sql`${base} order by rr.created_at desc limit 100`) as unknown as DbRow[]);
    ok(res, { items: rows });
  }));

  // Staff processes a return: approve / reject / receive / refund / cancel.
  app.patch("/api/v1/admin/returns/:id", teamOrderActionLimiter, requireRole("admin", "manager", "staff"), wrap(async (req, res) => {
    const input = parse(
      z.object({
        action: z.enum(["approve", "reject", "receive", "refund", "cancel"]),
        note: z.string().trim().max(500).optional(),
        amount: z.number().positive().max(10_000_000).optional(),
      }),
      req.body,
    );
    const [rr] = (await sql`
      select rr.*, oi.name_snapshot as item_name, oi.price_snapshot as item_price, oi.quantity as item_quantity,
             o.order_number, o.total, o.payment_status, o.payment_provider, o.payment_ref, o.payment_method
      from return_requests rr
      join order_items oi on oi.id = rr.order_item_id
      join orders o on o.id = rr.order_id
      where rr.id = ${req.params.id}`) as unknown as DbRow[];
    if (!rr) return fail(res, 404, "NOT_FOUND", "Return request not found");
    if (!canReturnAction(String(rr.status), input.action)) {
      return fail(res, 409, "INVALID_TRANSITION", `Cannot ${input.action} a return request that is ${rr.status}.`);
    }
    const note = input.note?.trim() || null;
    const actorId = req.user!.id;
    const actorRole = req.user!.role;
    if (input.action === "refund") {
      const [{ refunded }] = (await sql`
        select coalesce(sum(amount), 0)::float as refunded from refunds where order_id = ${rr.order_id}`) as unknown as Array<{ refunded: number }>;
      const suggested = defaultReturnRefund(Number(rr.item_price), Number(rr.quantity), Number(rr.total), Number(refunded));
      const amount = input.amount !== undefined ? roundBdt(input.amount) : suggested;
      if (amount > suggested + 0.001) {
        return fail(res, 409, "REFUND_EXCEEDS_ITEM", `At most ৳${formatTaka(suggested)} can be refunded for this return (item value or remaining order balance).`);
      }
      if (!(amount > 0)) return fail(res, 409, "ALREADY_REFUNDED", "There is no remaining refundable balance on this order.");
      const outcome = await performRefund({
        order: {
          id: rr.order_id,
          total: rr.total,
          payment_status: rr.payment_status,
          payment_provider: rr.payment_provider,
          payment_ref: rr.payment_ref,
        },
        amount,
        reason: `Return refund: ${String(rr.reason)}${note ? ` (${note})` : ""}`.slice(0, 300),
        orderItemId: String(rr.order_item_id),
        returnRequestId: String(rr.id),
        actorId,
        actorRole,
        idempotencyKey: `return-${String(rr.id)}-${amount}`,
        requestId: requestIdOf(res),
      });
      if (!outcome.ok) return fail(res, outcome.status, outcome.code, outcome.message);
      const [updated] = await sql`
        update return_requests set
          status = 'refunded', refund_amount = ${Number(outcome.refund.amount)}, staff_note = coalesce(${note}, staff_note),
          resolved_by = ${actorId}, resolved_at = now(), updated_at = now()
        where id = ${rr.id} returning *`;
      await recordOrderEvent(sql, {
        orderId: String(rr.order_id),
        type: "return_refunded",
        message: `Return refunded: ৳${formatTaka(Number(outcome.refund.amount))} for ${String(rr.item_name)}.`,
        actorId,
        actorRole,
        metadata: { return_id: String(rr.id), refund_id: String(outcome.refund.id), amount: Number(outcome.refund.amount) },
      });
      return ok(res, { return_request: updated, refund: outcome.refund, fully_refunded: outcome.fullyRefunded });
    }
    const to = RETURN_TRANSITIONS[input.action].to;
    const resolved = to === "rejected" || to === "cancelled";
    const [updated] = await sql`
      update return_requests set
        status = ${to}, staff_note = coalesce(${note}, staff_note),
        resolved_by = case when ${resolved} then ${actorId}::uuid else resolved_by end,
        resolved_at = case when ${resolved} then now() else resolved_at end,
        updated_at = now()
      where id = ${rr.id} returning *`;
    const labels: Record<string, string> = {
      approve: "Return approved.",
      reject: "Return rejected.",
      receive: "Returned item received.",
      cancel: "Return request cancelled.",
    };
    await recordOrderEvent(sql, {
      orderId: String(rr.order_id),
      type: `return_${to}`,
      message: `${labels[input.action] ?? "Return updated."}${note ? ` Note: ${note}` : ""}`,
      actorId,
      actorRole,
      metadata: { return_id: String(rr.id), from: rr.status, to },
    });
    ok(res, { return_request: updated });
  }));

  // Staff view of one order (buyer, internal events, returns, refunds).
  app.get("/api/v1/admin/orders/:id", teamOrderActionLimiter, requireRole("admin", "manager", "staff"), wrap(async (req, res) => {
    const order = await loadOrder(req.params.id, { events: true, includeInternal: true });
    if (!order) return fail(res, 404, "NOT_FOUND", "Order not found");
    const [buyer] = (await sql`select id, name, email, phone from users where id = ${order.user_id}`) as unknown as DbRow[];
    ok(res, { order: { ...order, buyer: buyer ?? null } });
  }));

  // Staff partial (or full) refund without a return request; item-based amounts default to price × quantity.
  app.post("/api/v1/admin/orders/:id/refunds", teamOrderActionLimiter, requireRole("admin", "manager", "staff"), wrap(async (req, res) => {
    const input = parse(
      z.object({
        orderItemId: z.string().uuid().optional(),
        quantity: z.number().int().min(1).max(99).optional(),
        amount: z.number().positive().max(10_000_000).optional(),
        reason: z.string().trim().min(3).max(300),
      }),
      req.body,
    );
    const [order] = (await sql`select * from orders where id = ${req.params.id}`) as unknown as DbRow[];
    if (!order) return fail(res, 404, "NOT_FOUND", "Order not found");
    let orderItemId: string | null = null;
    let amount = input.amount;
    if (input.orderItemId) {
      const [item] = (await sql`
        select * from order_items where id = ${input.orderItemId} and order_id = ${order.id}`) as unknown as DbRow[];
      if (!item) return fail(res, 404, "NOT_FOUND", "Order item not found");
      orderItemId = String(item.id);
      const qty = input.quantity ?? 1;
      if (qty > Number(item.quantity)) return fail(res, 400, "INVALID_QUANTITY", `This order has only ${item.quantity} of that item.`);
      if (amount === undefined) amount = roundBdt(Number(item.price_snapshot) * qty);
    }
    if (amount === undefined) return fail(res, 400, "AMOUNT_REQUIRED", "Provide an amount or an orderItemId.");
    const outcome = await performRefund({
      order,
      amount,
      reason: input.reason,
      orderItemId,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      idempotencyKey: `refund-${randomUUID()}`,
      requestId: requestIdOf(res),
    });
    if (!outcome.ok) return fail(res, outcome.status, outcome.code, outcome.message);
    ok(
      res,
      { refund: outcome.refund, fully_refunded: outcome.fullyRefunded, order: await loadOrder(String(order.id), { events: true, includeInternal: true }) },
      201,
    );
  }));

  // Internal staff note on an order (visible to the team only).
  app.post("/api/v1/admin/orders/:id/notes", teamOrderActionLimiter, requireRole("admin", "manager", "staff"), wrap(async (req, res) => {
    const input = parse(z.object({ note: z.string().trim().min(1).max(1000) }), req.body);
    const [order] = (await sql`select id from orders where id = ${req.params.id}`) as unknown as DbRow[];
    if (!order) return fail(res, 404, "NOT_FOUND", "Order not found");
    const [event] = (await sql`
      insert into order_events (order_id, type, message, visibility, actor_id, actor_role, metadata)
      values (${order.id}, 'note', ${input.note}, 'internal', ${req.user!.id}, ${req.user!.role}, '{}'::jsonb)
      returning *`) as unknown as DbRow[];
    ok(res, { note: event }, 201);
  }));

  // ------------------------------------------------------------ Build Advisor + Manual PC Builder
  const COMPONENT_SLUGS: string[] = [...COMPONENT_CATEGORIES];
  const componentCategoryEnum = z.enum(COMPONENT_CATEGORIES);

  // RAM kits and storage drives accept one ID or an ordered list (primary first);
  // other slots stay single. Arrays allow up to MAX_MULTI entries per category.
  const multiIdsSchema = z.union([z.string().uuid(), z.array(z.string().uuid()).min(1).max(MAX_MULTI)]);
  const selectedItemsSchema = z.object({
    processor: z.string().uuid().optional(),
    motherboard: z.string().uuid().optional(),
    ram: multiIdsSchema.optional(),
    "graphics-card": z.string().uuid().optional(),
    storage: multiIdsSchema.optional(),
    psu: z.string().uuid().optional(),
    case: z.string().uuid().optional(),
    cooler: z.string().uuid().optional(),
  });
  type SelectedItems = z.infer<typeof selectedItemsSchema>;

  function productLike(row: DbRow): PartProduct {
    return {
      id: String(row.id),
      name: String(row.name),
      slug: row.slug as string | undefined,
      brand: (row.brand as string | null) ?? null,
      price: Number(row.price),
      stock: Number(row.stock),
      category: String(row.category_slug),
      specs: (row.specs ?? {}) as Record<string, unknown>,
      imageUrl: ((row.image_urls as string[] | undefined)?.[0] ?? null) as string | null,
    };
  }

  function buildParts(build: DbRow): BuildParts {
    const parts: BuildParts = {};
    const ramExtras: PartProduct[] = [];
    const storageExtras: PartProduct[] = [];
    for (const item of build.items as DbRow[]) {
      const category = String(item.category_slug);
      const part: PartProduct = {
        id: String(item.product_id),
        name: String(item.product_name),
        slug: item.product_slug as string | undefined,
        brand: (item.brand as string | null) ?? null,
        price: Number(item.price_snapshot),
        stock: Number(item.stock),
        category,
        specs: (item.specs ?? {}) as Record<string, unknown>,
        imageUrl: ((item.image_urls as string[] | undefined)?.[0] ?? null) as string | null,
      };
      if (category === "ram" && parts.ram) ramExtras.push(part);
      else if (category === "storage" && parts.storage) storageExtras.push(part);
      else parts[category] = part;
    }
    if (ramExtras.length) parts.extraRam = ramExtras;
    if (storageExtras.length) parts.extraStorage = storageExtras;
    return parts;
  }

  function gpuRequired(build: DbRow): boolean {
    const intent = (build.intent ?? {}) as { primaryUse?: string | null };
    return ["gaming", "editing", "streaming", "3d"].includes(intent.primaryUse ?? "general");
  }

  /** Attach a fresh RigCheck (physical compatibility + stock, no budget) to a saved build. */
  function attachCheck(build: DbRow): DbRow {
    const parts = buildParts(build) as BuildParts;
    const requireGpu = gpuRequired(build);
    const detailed = checkBuildDetailed(parts, { requireGpu, budgetBdt: null });
    return {
      ...build,
      check: {
        ok: detailed.ok,
        checks: detailed.checks,
        summary: detailed.summary,
        missing: detailed.missing,
        errors: detailed.errors,
        estimatedWattage: detailed.estimatedWattage,
        gpuRecommendedPsuW: detailed.gpuRecommendedPsuW,
        recommendedPsuW: detailed.recommendedPsuW,
        itemCount: detailed.itemCount,
        total: detailed.total,
      },
    };
  }

  async function loadBuild(id: string): Promise<DbRow | null> {
    const [build] = (await sql`select * from builds where id = ${id}`) as unknown as DbRow[];
    if (!build) return null;
    const items = await sql`
      select bi.*, p.name as product_name, p.slug as product_slug, p.brand, p.image_urls, p.specs, p.stock,
             c.slug as category_slug, c.name as category_name
      from build_items bi
      join products p on p.id = bi.product_id
      join categories c on c.id = p.category_id
      where bi.build_id = ${id}
      order by bi.position asc, bi.id asc`;
    return attachCheck({ ...build, items });
  }

  function optionalUserId(req: Request): string | null {
    try {
      const raw = req.headers.cookie ?? "";
      for (const part of raw.split(";")) {
        const [k, ...v] = part.trim().split("=");
        if (k === AUTH_COOKIE) {
          const payload = jwt.verify(decodeURIComponent(v.join("=")), getJwtSecret()) as { sub?: string };
          return payload.sub ?? null;
        }
      }
      const auth = req.headers.authorization;
      if (auth?.startsWith("Bearer ")) {
        const payload = jwt.verify(auth.slice(7), getJwtSecret()) as { sub?: string };
        return payload.sub ?? null;
      }
    } catch {
      return null;
    }
    return null;
  }

  /**
   * Load selected component IDs from the catalog, enforcing category, active +
   * approved. RAM and storage accept an ID or an ordered ID list (primary first);
   * the first becomes the slot's primary part and the rest go to extraRam /
   * extraStorage. Duplicate IDs are allowed so a builder can add the same kit twice.
   */
  async function resolveSelectedParts(selected: SelectedItems): Promise<{
    parts: BuildParts;
    categoryIdByProduct: Map<string, string>;
    unavailable: string[];
  }> {
    const entries: Array<[string, string]> = [];
    for (const [cat, value] of Object.entries(selected)) {
      if (!COMPONENT_SLUGS.includes(cat) || value == null) continue;
      if (Array.isArray(value)) {
        if (isMultiCategory(cat)) for (const id of value.slice(0, MAX_MULTI)) entries.push([cat, id]);
      } else if (typeof value === "string" && value.length > 0) {
        entries.push([cat, value]);
      }
    }
    const ids = [...new Set(entries.map(([, id]) => id))];
    if (!ids.length) return { parts: {}, categoryIdByProduct: new Map(), unavailable: [] };
    const rows = (await sql`
      select p.id, p.category_id, p.name, p.slug, p.brand, p.price, p.stock, p.image_urls, p.specs,
             c.slug as category_slug
      from products p join categories c on c.id = p.category_id
      where p.id in ${sql(ids)} and p.is_active = true and p.approval_status = 'approved'
        and c.slug in ${sql(COMPONENT_SLUGS)}`) as unknown as DbRow[];
    const byId = new Map(rows.map((r) => [String(r.id), r]));
    const parts: BuildParts = {};
    const ramExtras: PartProduct[] = [];
    const storageExtras: PartProduct[] = [];
    const categoryIdByProduct = new Map<string, string>();
    const unavailable: string[] = [];
    for (const [cat, id] of entries) {
      const row = byId.get(id);
      if (!row || String(row.category_slug) !== cat) {
        if (!unavailable.includes(id)) unavailable.push(id);
        continue;
      }
      const part = productLike(row);
      categoryIdByProduct.set(id, String(row.category_id));
      if (cat === "ram") {
        if (!parts.ram) parts.ram = part;
        else ramExtras.push(part);
      } else if (cat === "storage") {
        if (!parts.storage) parts.storage = part;
        else storageExtras.push(part);
      } else {
        parts[cat] = part;
      }
    }
    if (ramExtras.length) parts.extraRam = ramExtras;
    if (storageExtras.length) parts.extraStorage = storageExtras;
    return { parts, categoryIdByProduct, unavailable };
  }

  /** Serialise a manual-builder check payload (used by live check + the builder UI). */
  function buildCheckPayload(parts: BuildParts, opts: { requireGpu: boolean; budgetBdt: number | null }) {
    const detailed = checkBuildDetailed(parts, { requireGpu: opts.requireGpu, budgetBdt: opts.budgetBdt });
    const items = SLOT_ORDER.flatMap((cat) =>
      listCategory(parts, cat).map((p, index) => ({
        category: cat,
        categoryLabel: CATEGORY_LABELS[cat] ?? cat,
        slotIndex: index,
        productId: p.id,
        name: p.name,
        slug: p.slug ?? null,
        brand: p.brand ?? null,
        price: p.price,
        stock: p.stock,
        imageUrl: p.imageUrl ?? null,
        specs: p.specs,
        reason: describePart(cat, p),
      })),
    );
    return {
      ok: detailed.ok,
      checks: detailed.checks,
      summary: detailed.summary,
      missing: detailed.missing,
      required: requiredCategories(parts, opts.requireGpu),
      errors: detailed.errors,
      total: detailed.total,
      itemCount: detailed.itemCount,
      estimatedWattage: detailed.estimatedWattage,
      gpuRecommendedPsuW: detailed.gpuRecommendedPsuW,
      recommendedPsuW: detailed.recommendedPsuW,
      budgetBdt: opts.budgetBdt,
      budgetDelta: opts.budgetBdt != null ? opts.budgetBdt - detailed.total : null,
      requireGpu: opts.requireGpu,
      items,
    };
  }

  async function uniqueBuildSlug(title: string): Promise<string> {
    const base = slugify(title) || "pc-build";
    let slug = `${base}-${randomUUID().slice(0, 6)}`;
    for (let i = 0; i < 5; i++) {
      const [taken] = await sql`select id from builds where public_slug = ${slug}`;
      if (!taken) break;
      slug = `${base}-${randomUUID().slice(0, 6)}`;
    }
    return slug;
  }

  // ---- Build Advisor v2: extraction with per-user rate limits + telemetry ----
  const EXTRACT_WINDOW_LIMIT = 10;
  const EXTRACT_DAILY_CAP = 60;

  app.post("/api/v1/builds/extract", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ text: z.string().trim().min(3).max(2000) }), req.body);
    const userId = req.user!.id;

    const [{ recent }] = (await sql`
      select count(*)::int as recent from ai_runs
      where user_id = ${userId} and stage = 'intent_extraction' and created_at > now() - interval '10 minutes'`) as unknown as Array<{ recent: number }>;
    if (Number(recent) >= EXTRACT_WINDOW_LIMIT) {
      return fail(res, 429, "RATE_LIMITED", "AI request limit reached (10 per 10 minutes). Try again shortly or use the guided form.");
    }
    const [{ today }] = (await sql`
      select count(*)::int as today from ai_runs
      where user_id = ${userId} and stage = 'intent_extraction' and created_at > now() - interval '1 day'`) as unknown as Array<{ today: number }>;
    if (Number(today) >= EXTRACT_DAILY_CAP) {
      return fail(res, 429, "RATE_LIMITED", "Daily AI request limit reached. Try again tomorrow or use the guided form.");
    }

    const provider = getIntentProvider();
    const started = Date.now();
    try {
      const result = await provider.extractIntent(input.text);
      const [run] = (await sql`
        insert into ai_runs (user_id, stage, model, prompt_version, raw_output, schema_ok, latency_ms, token_usage)
        values (${userId}, 'intent_extraction', ${result.model}, ${PROMPT_VERSION}, ${sql.json(result.raw as never)}, true, ${result.latencyMs},
                ${result.usage ? sql.json(result.usage as never) : null})
        returning id`) as unknown as Array<{ id: string }>;
      ok(res, {
        intent: result.intent,
        provider: result.provider,
        latencyMs: result.latencyMs,
        promptVersion: PROMPT_VERSION,
        extractId: run.id,
        fallback: false,
      });
    } catch (err) {
      await sql`
        insert into ai_runs (user_id, stage, model, prompt_version, raw_output, schema_ok, latency_ms)
        values (${userId}, 'intent_extraction', ${provider.model}, ${PROMPT_VERSION}, ${sql.json({ error: String(err) } as never)}, false, ${Date.now() - started})`;
      ok(res, {
        intent: null,
        provider: provider.name,
        latencyMs: Date.now() - started,
        promptVersion: PROMPT_VERSION,
        extractId: null,
        fallback: true,
        message: "AI extraction unavailable — please use the guided form.",
      });
    }
  }));

  // ---- Manual builder: live RigCheck (auth optional) ----
  app.post("/api/v1/builds/check", wrap(async (req, res) => {
    const input = parse(
      z.object({
        items: selectedItemsSchema.default({}),
        requireGpu: z.boolean().optional().default(false),
        budgetBdt: z.number().int().positive().max(100_000_000).nullable().optional(),
      }),
      req.body ?? {},
    );
    const { parts, unavailable } = await resolveSelectedParts(input.items);
    ok(res, {
      ...buildCheckPayload(parts, { requireGpu: input.requireGpu, budgetBdt: input.budgetBdt ?? null }),
      unavailableIds: unavailable,
    });
  }));

  // ---- Manual builder: compatible part chooser (auth optional) ----
  type PartFilterField = { key: string; label: string; kind: "select" | "min" | "max" | "toggle" | "contains"; unit?: string };
  const PART_FILTER_FIELDS: Record<string, PartFilterField[]> = {
    processor: [
      { key: "socket", label: "Socket", kind: "select" },
      { key: "cores", label: "Cores (min)", kind: "min" },
      { key: "tdp_w", label: "TDP (max)", kind: "max", unit: "W" },
      { key: "includes_cooler", label: "Includes cooler", kind: "toggle" },
    ],
    motherboard: [
      { key: "socket", label: "Socket", kind: "select" },
      { key: "ram_type", label: "Memory type", kind: "select" },
      { key: "form_factor", label: "Form factor", kind: "select" },
      { key: "m2_slots", label: "M.2 slots (min)", kind: "min" },
      { key: "wifi", label: "Wi-Fi", kind: "toggle" },
    ],
    ram: [
      { key: "type", label: "Type", kind: "select" },
      { key: "capacity_gb", label: "Capacity (min)", kind: "min", unit: "GB" },
      { key: "speed_mhz", label: "Speed (min)", kind: "min", unit: "MHz" },
    ],
    "graphics-card": [
      { key: "chipset", label: "Chipset", kind: "select" },
      { key: "vram_gb", label: "VRAM (min)", kind: "min", unit: "GB" },
      { key: "length_mm", label: "Length (max)", kind: "max", unit: "mm" },
    ],
    storage: [
      { key: "kind", label: "Type", kind: "select" },
      { key: "capacity_gb", label: "Capacity (min)", kind: "min", unit: "GB" },
    ],
    psu: [
      { key: "wattage", label: "Wattage (min)", kind: "min", unit: "W" },
      { key: "efficiency", label: "Efficiency", kind: "select" },
      { key: "modular", label: "Modular", kind: "toggle" },
      { key: "form_factor", label: "Form factor", kind: "select" },
    ],
    case: [
      { key: "supported_form_factors", label: "Supports board", kind: "contains" },
      { key: "color", label: "Colour", kind: "select" },
      { key: "max_gpu_length_mm", label: "GPU clearance (min)", kind: "min", unit: "mm" },
    ],
    cooler: [
      { key: "kind", label: "Type", kind: "select" },
      { key: "supported_sockets", label: "Supports socket", kind: "contains" },
      { key: "height_mm", label: "Height (max)", kind: "max", unit: "mm" },
    ],
  };

  const partsQuerySchema = z.object({
    category: componentCategoryEnum,
    selected: selectedItemsSchema.default({}),
    requireGpu: z.boolean().optional().default(false),
    q: z.string().trim().max(120).optional().default(""),
    brand: z.string().trim().max(80).optional(),
    sort: z.enum(["recommended", "price-asc", "price-desc", "rating", "newest"]).optional().default("recommended"),
    page: z.coerce.number().int().min(1).max(500).optional().default(1),
    pageSize: z.coerce.number().int().min(1).max(60).optional().default(12),
    compatibleOnly: z.boolean().optional().default(true),
    inStock: z.boolean().optional().default(true),
    filters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    // RAM/storage only: "replace" the part at slotIndex (default primary) or "add" another kit/drive.
    mode: z.enum(["replace", "add"]).optional().default("replace"),
    slotIndex: z.coerce.number().int().min(0).max(MAX_MULTI - 1).optional().default(0),
  });

  app.post("/api/v1/builds/parts", wrap(async (req, res) => {
    const input = parse(partsQuerySchema, req.body ?? {});
    const fields = PART_FILTER_FIELDS[input.category] ?? [];
    const fieldByKey = new Map(fields.map((f) => [f.key, f]));
    const filters = input.filters ?? {};

    // 1) Filter in SQL using only allow-listed spec keys and parameterised values.
    let where = sql`where p.is_active = true and p.approval_status = 'approved' and c.slug = ${input.category}`;
    if (input.q) {
      const pat = `%${input.q.replace(/[%_]/g, "\\$&")}%`;
      where = sql`${where} and (p.name ilike ${pat} or p.brand ilike ${pat})`;
    }
    if (input.brand) where = sql`${where} and lower(p.brand) = lower(${input.brand})`;
    if (input.inStock) where = sql`${where} and p.stock > 0`;
    for (const [key, raw] of Object.entries(filters)) {
      const field = fieldByKey.get(key);
      if (!field || raw === null || raw === undefined || raw === "") continue;
      if (field.kind === "toggle") {
        if (raw === true || raw === "true") where = sql`${where} and lower(p.specs->>${key}) = 'true'`;
        continue;
      }
      if (field.kind === "select") {
        where = sql`${where} and lower(trim(p.specs->>${key})) = lower(${String(raw)})`;
      } else if (field.kind === "contains") {
        where = sql`${where} and exists (
          select 1 from jsonb_array_elements_text(
            case when jsonb_typeof(p.specs->${key}) = 'array' then p.specs->${key} else '[]'::jsonb end
          ) as v where lower(v) = lower(${String(raw)})
        )`;
      } else {
        const n = Number(raw);
        if (!Number.isFinite(n)) continue;
        if (field.kind === "min") {
          where = sql`${where} and jsonb_typeof(p.specs->${key}) = 'number' and (p.specs->>${key})::numeric >= ${n}`;
        } else {
          where = sql`${where} and jsonb_typeof(p.specs->${key}) = 'number' and (p.specs->>${key})::numeric <= ${n}`;
        }
      }
    }
    const rows = (await sql`
      select p.*, c.slug as category_slug
      from products p join categories c on c.id = p.category_id
      ${where}
      order by p.created_at desc
      limit 500`) as unknown as DbRow[];

    // 2) Facet options + brands come from the whole category so options never disappear.
    const allRows = (await sql`
      select p.specs, p.brand from products p join categories c on c.id = p.category_id
      where p.is_active = true and p.approval_status = 'approved' and c.slug = ${input.category}`) as unknown as DbRow[];
    const options: Record<string, string[]> = {};
    const brandSet = new Set<string>();
    for (const row of allRows) {
      if (row.brand) brandSet.add(String(row.brand));
      const specs = (row.specs ?? {}) as Record<string, unknown>;
      for (const field of fields) {
        if (field.kind !== "select" && field.kind !== "contains") continue;
        const raw = specs[field.key];
        const vals = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" && raw ? [raw] : [];
        const set = (options[field.key] ??= []);
        for (const v of vals) if (!set.includes(v)) set.push(v);
      }
    }
    for (const key of Object.keys(options)) options[key].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const brands = [...brandSet].sort((a, b) => a.localeCompare(b));

    // 3) Annotate every candidate with server-side compatibility against the current build.
    const { parts } = await resolveSelectedParts(input.selected);
    const currentList = listCategory(parts, input.category);
    const selectedId =
      input.mode === "add"
        ? null
        : (currentList[Math.min(input.slotIndex, Math.max(currentList.length - 1, 0))]?.id ?? null);
    const now = Date.now();
    const annotated = rows.map((row) => {
      const p = productLike(row);
      const compat = candidateCompatibility(parts, input.category, p, {
        requireGpu: input.requireGpu,
        mode: input.mode,
        index: input.slotIndex,
      });
      const compareRaw = row.compare_at_price != null ? Number(row.compare_at_price) : null;
      const dealLive = compareRaw !== null && compareRaw > p.price && (!row.deal_ends_at || new Date(String(row.deal_ends_at)).getTime() > now);
      return {
        id: p.id,
        name: p.name,
        slug: p.slug ?? "",
        brand: p.brand ?? null,
        price: p.price,
        compareAtPrice: dealLive ? compareRaw : null,
        stock: p.stock,
        imageUrls: ((row.image_urls as string[] | null) ?? []) as string[],
        ratingAvg: Number(row.rating_avg ?? 0),
        ratingCount: Number(row.rating_count ?? 0),
        specs: p.specs,
        categorySlug: input.category,
        reason: describePart(input.category, p),
        compatible: compat.compatible,
        reasons: compat.reasons,
        selected: p.id === selectedId,
        createdAt: String(row.created_at ?? ""),
      };
    });

    if (input.sort === "price-asc") annotated.sort((a, b) => a.price - b.price);
    else if (input.sort === "price-desc") annotated.sort((a, b) => b.price - a.price);
    else if (input.sort === "rating") annotated.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount);
    else if (input.sort === "newest") annotated.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else {
      annotated.sort(
        (a, b) => Number(b.compatible) - Number(a.compatible) || b.ratingCount - a.ratingCount || b.ratingAvg - a.ratingAvg,
      );
    }

    const compatibleTotal = annotated.filter((i) => i.compatible).length;
    const list = input.compatibleOnly ? annotated.filter((i) => i.compatible) : annotated;
    const total = list.length;
    const start = (input.page - 1) * input.pageSize;
    const items = list.slice(start, start + input.pageSize);
    ok(res, {
      category: input.category,
      categoryLabel: CATEGORY_LABELS[input.category] ?? input.category,
      items,
      total,
      page: input.page,
      pageSize: input.pageSize,
      compatibleTotal,
      fields: fields.map((f) => ({
        ...f,
        options: f.kind === "select" || f.kind === "contains" ? (options[f.key] ?? []) : undefined,
      })),
      brands,
    });
  }));

  // ---- Manual builder: save a verified build (auth required) ----
  const manualBuildSchema = z.object({
    items: selectedItemsSchema,
    title: z.string().trim().min(2).max(160).optional(),
    isPublic: z.boolean().optional().default(false),
    intentSummary: z.string().trim().max(500).optional(),
    requireGpu: z.boolean().optional().default(false),
    budgetBdt: z.number().int().positive().max(100_000_000).nullable().optional(),
  });

  app.post("/api/v1/builds/manual", requireAuth, wrap(async (req, res) => {
    const input = parse(manualBuildSchema, req.body ?? {});
    const { parts, categoryIdByProduct, unavailable } = await resolveSelectedParts(input.items);
    if (unavailable.length) {
      return fail(res, 400, "PART_UNAVAILABLE", "Some selected parts are no longer available — remove them in the builder and run RigCheck again.");
    }
    if (!Object.keys(parts).length) return fail(res, 400, "EMPTY_BUILD", "Choose at least one part before saving the build.");
    const budgetBdt = input.budgetBdt ?? null;
    const detailed = checkBuildDetailed(parts, { requireGpu: input.requireGpu, budgetBdt });
    if (!detailed.ok) {
      const missing = detailed.missing.map((c) => CATEGORY_LABELS[c] ?? c);
      const issues = [...detailed.errors, ...(missing.length ? [`missing parts: ${missing.join(", ")}`] : [])];
      return fail(res, 422, "RIGCHECK_FAILED", issues.join("; "));
    }
    const title = input.title?.trim() || "Custom PC build";
    const slug = await uniqueBuildSlug(title);
    const intent = intentSchema.parse({
      budgetBdt,
      primaryUse: input.requireGpu ? "gaming" : "general",
      target: null,
      brands: [],
      avoidBrands: [],
      formFactor: null,
      color: null,
      notes: input.intentSummary ?? null,
      confidence: 1,
      missingFields: [],
    });
    const usedCats = SLOT_ORDER.filter((cat) => listCategory(parts, cat).length > 0);
    const rationale = usedCats
      .flatMap((cat) =>
        listCategory(parts, cat).map((part) => `${CATEGORY_LABELS[cat] ?? cat}: ${describePart(cat, part)} (${part.name})`),
      )
      .join("\n");
    const created = await sql.begin(async (tx) => {
      const [b] = await tx`
        insert into builds (user_id, public_slug, title, prompt_text, intent, rationale, warnings, total_price, model, prompt_version, is_public, source)
        values (${req.user!.id}, ${slug}, ${title}, null, ${tx.json(intent as never)}, ${rationale}, ${tx.json([] as never)},
                ${detailed.total}, null, null, ${input.isPublic}, 'manual')
        returning *`;
      for (const cat of usedCats) {
        const list = listCategory(parts, cat);
        for (let i = 0; i < list.length; i++) {
          const part = list[i];
          await tx`
            insert into build_items (build_id, category_id, product_id, price_snapshot, reason, position)
            values (${b.id}, ${categoryIdByProduct.get(part.id)!}, ${part.id}, ${part.price}, ${describePart(cat, part)}, ${i})`;
        }
      }
      return b;
    });
    ok(res, { build: await loadBuild(created.id) }, 201);
  }));

  // ---- Build Advisor: create a build from a confirmed intent ----
  const buildCreateSchema = z.object({
    title: z.string().trim().max(160).optional(),
    promptText: z.string().trim().max(2000).optional(),
    extractId: z.string().uuid().optional(),
    intent: intentSchema,
  });

  app.post("/api/v1/builds", requireAuth, wrap(async (req, res) => {
    const input = parse(buildCreateSchema, req.body);
    if (!input.intent.budgetBdt) {
      return fail(res, 400, "BUDGET_REQUIRED", "Set a budget first (or extract it from your request)");
    }
    const rows = (await sql`
      select p.*, c.slug as category_slug
      from products p join categories c on c.id = p.category_id
      where p.is_active = true and p.approval_status = 'approved' and p.stock > 0
        and c.slug in ${sql(COMPONENT_SLUGS)}`) as unknown as DbRow[];
    const parts = rows.map(productLike);
    const categoryIdByPart = new Map(rows.map((r) => [String(r.id), String(r.category_id)]));
    let result;
    try {
      result = buildPC(parts, input.intent);
    } catch (err) {
      return fail(res, 422, "BUILD_FAILED", (err as Error).message);
    }
    const requireGpu = ["gaming", "editing", "streaming", "3d"].includes(input.intent.primaryUse ?? "general");
    const check = validateBuild(result.items, { requireGpu, budgetBdt: result.warnings.length ? null : input.intent.budgetBdt });
    if (!check.ok) return fail(res, 422, "BUILD_FAILED", `RigCheck failed: ${check.errors.join("; ")}`);

    // Server decides model / prompt version / source from the extraction run — never from the client.
    let extraction: DbRow | null = null;
    if (input.extractId) {
      const [run] = (await sql`
        select id, model, prompt_version from ai_runs
        where id = ${input.extractId} and user_id = ${req.user!.id} and stage = 'intent_extraction' and schema_ok = true`) as unknown as DbRow[];
      extraction = run ?? null;
    }
    const source = extraction ? "ai" : "guided";
    const model = extraction && extraction.model ? String(extraction.model) : null;
    const promptVersion = extraction ? String(extraction.prompt_version ?? PROMPT_VERSION) : null;
    const slug = await uniqueBuildSlug(input.title || `pc-build-${input.intent.primaryUse ?? "general"}`);
    const rationale = Object.entries(result.reasons).map(([c, r]) => `${c}: ${r}`).join("\n");
    const build = await sql.begin(async (tx) => {
      const [created] = await tx`
        insert into builds (user_id, public_slug, title, prompt_text, intent, rationale, warnings, total_price, model, prompt_version, is_public, source)
        values (${req.user!.id}, ${slug}, ${input.title ?? null}, ${input.promptText ?? null},
                ${tx.json(input.intent as never)}, ${rationale}, ${tx.json(result.warnings as never)},
                ${result.total}, ${model}, ${promptVersion}, false, ${source})
        returning *`;
      for (const cat of SLOT_ORDER) {
        const part = listCategory(result.items, cat)[0];
        if (!part) continue;
        await tx`
          insert into build_items (build_id, category_id, product_id, price_snapshot, reason, position)
          values (${created.id}, ${categoryIdByPart.get(part.id)!}, ${part.id}, ${part.price}, ${result.reasons[cat] ?? null}, 0)`;
      }
      if (extraction) {
        await tx`
          insert into ai_runs (build_id, user_id, stage, model, prompt_version, schema_ok)
          values (${created.id}, ${req.user!.id}, 'build', ${model}, ${promptVersion}, true)`;
        await tx`update ai_runs set build_id = ${created.id} where id = ${extraction.id}`;
      }
      return created;
    });
    ok(res, { build: await loadBuild(build.id) }, 201);
  }));

  app.get("/api/v1/me/builds", requireAuth, wrap(async (req, res) => {
    const rows = await sql`select id from builds where user_id = ${req.user!.id} order by created_at desc limit 50`;
    const builds = [];
    for (const r of rows) builds.push(await loadBuild(r.id));
    ok(res, { builds });
  }));

  app.get("/api/v1/builds/:slug", wrap(async (req, res) => {
    const [build] = await sql`select * from builds where public_slug = ${req.params.slug}`;
    if (!build) return fail(res, 404, "NOT_FOUND", "Build not found");
    if (!build.is_public && optionalUserId(req) !== build.user_id) {
      return fail(res, 404, "NOT_FOUND", "Build not found");
    }
    ok(res, { build: await loadBuild(build.id) });
  }));

  app.patch("/api/v1/builds/:id", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ title: z.string().trim().min(1).max(160).optional(), isPublic: z.boolean().optional() }), req.body);
    const [cur] = await sql`select * from builds where id = ${req.params.id} and user_id = ${req.user!.id}`;
    if (!cur) return fail(res, 404, "NOT_FOUND", "Build not found");
    const [build] = await sql`
      update builds set
        title = ${input.title ?? cur.title},
        is_public = ${input.isPublic ?? cur.is_public},
        updated_at = now()
      where id = ${cur.id} returning *`;
    ok(res, { build: await loadBuild(build.id) });
  }));

  app.delete("/api/v1/builds/:id", requireAuth, wrap(async (req, res) => {
    const rows = await sql`delete from builds where id = ${req.params.id} and user_id = ${req.user!.id} returning id`;
    if (!rows.length) return fail(res, 404, "NOT_FOUND", "Build not found");
    ok(res, { deleted: true });
  }));

  // Duplicate: owner can copy any of their builds; a public build can be remixed by any signed-in user.
  app.post("/api/v1/builds/:id/duplicate", requireAuth, wrap(async (req, res) => {
    const [src] = (await sql`select * from builds where id = ${req.params.id}`) as unknown as DbRow[];
    if (!src || (src.user_id !== req.user!.id && !src.is_public)) return fail(res, 404, "NOT_FOUND", "Build not found");
    const srcItems = (await sql`
      select category_id, product_id, price_snapshot, reason, position from build_items
      where build_id = ${src.id} order by position asc, id asc`) as unknown as DbRow[];
    if (!srcItems.length) return fail(res, 409, "EMPTY_BUILD", "This build has no parts to duplicate.");
    const baseTitle = `${String(src.title ?? "Custom PC build")} (remix)`.slice(0, 160);
    const slug = await uniqueBuildSlug(baseTitle);
    const created = await sql.begin(async (tx) => {
      const [b] = await tx`
        insert into builds (user_id, public_slug, title, prompt_text, intent, rationale, warnings, total_price, model, prompt_version, is_public, source, pinned_product_id)
        values (${req.user!.id}, ${slug}, ${baseTitle}, ${src.prompt_text ?? null},
                ${src.intent ? tx.json(src.intent as never) : null}, ${src.rationale ?? null}, ${tx.json((src.warnings ?? []) as never)},
                ${src.total_price}, ${src.model ?? null}, ${src.prompt_version ?? null}, false, ${src.source ?? "ai"}, ${src.pinned_product_id ?? null})
        returning *`;
      for (const item of srcItems) {
        await tx`
          insert into build_items (build_id, category_id, product_id, price_snapshot, reason, position)
          values (${b.id}, ${item.category_id}, ${item.product_id}, ${item.price_snapshot}, ${item.reason ?? null}, ${Number(item.position ?? 0)})`;
      }
      return b;
    });
    ok(res, { build: await loadBuild(created.id) }, 201);
  }));

  app.post("/api/v1/builds/:id/swap-options", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ category: componentCategoryEnum }), req.body);
    const build = await loadBuild(req.params.id);
    if (!build || build.user_id !== req.user!.id) return fail(res, 404, "NOT_FOUND", "Build not found");
    const parts = buildParts(build);
    const currentList = listCategory(parts, input.category);
    const current = currentList[0];
    const intent = (build.intent ?? {}) as { budgetBdt?: number | null };
    const budget = intent.budgetBdt ?? null;
    const baseTotal = totalOf(parts);
    const rows = (await sql`
      select p.*, c.slug as category_slug
      from products p join categories c on c.id = p.category_id
      where p.is_active = true and p.approval_status = 'approved' and p.stock > 0 and c.slug = ${input.category}`) as unknown as DbRow[];
    const options = [];
    for (const row of rows) {
      const cand = productLike(row);
      if (current && cand.id === current.id) continue;
      // Manual builds can carry extra RAM kits / drives: swapping replaces only the primary part.
      const trial = withPrimaryPart(parts, input.category, cand);
      // Physical compatibility only here; budget impact is surfaced separately so the
      // UI can explain why a pricier swap is not selectable.
      const check = validateBuild(trial, { requireGpu: gpuRequired(build), budgetBdt: null });
      if (check.ok) {
        const totalAfter = baseTotal - (current?.price ?? 0) + cand.price;
        options.push({
          product: {
            id: cand.id,
            name: cand.name,
            slug: cand.slug,
            brand: cand.brand,
            price: cand.price,
            stock: cand.stock,
            imageUrl: cand.imageUrl,
            reason: describePart(input.category, cand),
          },
          priceDelta: current ? cand.price - current.price : cand.price,
          totalAfter,
          overBudget: budget != null && totalAfter > budget,
          overBudgetBy: budget != null && totalAfter > budget ? totalAfter - budget : 0,
          why: describePart(input.category, cand),
        });
      }
    }
    options.sort(
      (a, b) => Number(a.overBudget) - Number(b.overBudget) || Math.abs(a.priceDelta) - Math.abs(b.priceDelta),
    );
    ok(res, { options: options.slice(0, 12), budgetBdt: budget });
  }));

  app.post("/api/v1/builds/:id/swap", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ category: componentCategoryEnum, productId: z.string().uuid() }), req.body);
    const build = await loadBuild(req.params.id);
    if (!build || build.user_id !== req.user!.id) return fail(res, 404, "NOT_FOUND", "Build not found");
    const [row] = (await sql`
      select p.*, c.slug as category_slug
      from products p join categories c on c.id = p.category_id
      where p.id = ${input.productId} and p.is_active = true and p.approval_status = 'approved' and p.stock > 0`) as unknown as DbRow[];
    if (!row || row.category_slug !== input.category) {
      return fail(res, 400, "INVALID_PART", "Product is not an available part for that category");
    }
    const cand = productLike(row);
    const parts = buildParts(build);
    const intent = (build.intent ?? {}) as { budgetBdt?: number | null };
    const trial = withPrimaryPart(parts, input.category, cand);
    const totalAfter = totalOf(trial);
    const budget = intent.budgetBdt ?? null;
    if (budget != null && totalAfter > budget) {
      return fail(res, 400, "RIGCHECK_FAILED", `over budget: swapping to ${cand.name} makes the build ৳${totalAfter - budget} over your ৳${budget} budget.`);
    }
    const check = validateBuild(trial, { requireGpu: gpuRequired(build), budgetBdt: null });
    if (!check.ok) return fail(res, 400, "RIGCHECK_FAILED", check.errors.join("; "));
    await sql.begin(async (tx) => {
      // Replace only the primary part; additional RAM kits / storage drives stay untouched.
      await tx`delete from build_items where build_id = ${build.id} and category_id = ${row.category_id} and position = 0`;
      await tx`
        insert into build_items (build_id, category_id, product_id, price_snapshot, reason, position)
        values (${build.id}, ${row.category_id}, ${cand.id}, ${cand.price}, ${describePart(input.category, cand)}, 0)`;
      await tx`update builds set total_price = ${totalAfter}, updated_at = now() where id = ${build.id}`;
    });
    ok(res, { build: await loadBuild(build.id) });
  }));

  app.post("/api/v1/builds/:id/add-to-cart", requireAuth, wrap(async (req, res) => {
    const build = await loadBuild(req.params.id);
    if (!build || build.user_id !== req.user!.id) return fail(res, 404, "NOT_FOUND", "Build not found");
    const items = build.items as DbRow[];
    if (!items.length) return fail(res, 409, "EMPTY_BUILD", "This build has no parts to add.");
    await sql.begin(async (tx) => {
      for (const item of items) {
        const [product] = await tx`
          select id, name, stock, is_active, approval_status from products where id = ${item.product_id}`;
        if (!product || !product.is_active || product.approval_status !== "approved") {
          throw httpError(409, "PART_UNAVAILABLE", `${String(item.product_name)} is no longer available — remove it from the build and re-check.`);
        }
        if (Number(product.stock) <= 0) {
          throw httpError(409, "OUT_OF_STOCK", `${String(product.name)} is out of stock.`);
        }
        const [existing] = await tx`select quantity from cart_items where user_id = ${req.user!.id} and product_id = ${item.product_id}`;
        const nextQty = Number(existing?.quantity ?? 0) + 1;
        if (nextQty > Number(product.stock)) {
          throw httpError(409, "INSUFFICIENT_STOCK", `Only ${product.stock} in stock for ${product.name}.`);
        }
        await tx`
          insert into cart_items (user_id, product_id, quantity)
          values (${req.user!.id}, ${item.product_id}, ${nextQty})
          on conflict (user_id, product_id) do update set quantity = excluded.quantity, updated_at = now()`;
      }
    });
    ok(res, { cart: await cartFor(req.user!.id) });
  }));
}
