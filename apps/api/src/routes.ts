import {
  addressSchema,
  bannerCreateSchema,
  bannerUpdateSchema,
  loginSchema,
  paginationQuerySchema,
  productCreateSchema,
  registerSchema,
  reviewSchema,
  intentSchema,
  sellerApplySchema,
  slugify,
  type ApiResult,
} from "@rigbd/shared";
import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";

import { AUTH_COOKIE, type AuthRequest, clearAuthCookie, hashPassword, requireAuth, requireRole, setAuthCookie, signToken, verifyPassword } from "./auth";
import { getDb } from "./db";
import { confirmOrderPaid, createPaymentIntent, paymentMode, syncStripePayment } from "./payments";
import { randomUUID } from "node:crypto";

import jwt from "jsonwebtoken";

import { getIntentProvider, PROMPT_VERSION } from "./ai/provider";
import { buildPC } from "./builds/builder";
import { totalOf, validateBuild, type PartProduct } from "./builds/rigcheck";
import { getJwtSecret } from "./env";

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

  async function loadOrder(id: string): Promise<DbRow | null> {
    const [order] = (await sql`select * from orders where id = ${id}`) as unknown as DbRow[];
    if (!order) return null;
    const subs = (await sql`
      select so.*, s.shop_name as seller_shop_name
      from sub_orders so left join sellers s on s.id = so.seller_id
      where so.order_id = ${id} order by so.created_at asc`) as unknown as DbRow[];
    for (const sub of subs) {
      sub.items = await sql`
        select * from order_items where sub_order_id = ${sub.id} order by created_at asc`;
    }
    return { ...order, sub_orders: subs };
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
    if (!user || !user.is_active || !(await verifyPassword(input.password, user.password_hash))) {
      return fail(res, 401, "INVALID_CREDENTIALS", "Invalid email or password");
    }
    const pub = { id: user.id, name: user.name, email: user.email, role: user.role };
    setAuthCookie(res, signToken(pub as never));
    ok(res, { user: pub });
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
    if (category) where = sql`${where} and (c.slug = ${category} or p.category_id::text = ${category})`;
    if (brand) where = sql`${where} and p.brand ilike ${brand}`;
    if (minPrice !== null && Number.isFinite(minPrice)) where = sql`${where} and p.price >= ${minPrice}`;
    if (maxPrice !== null && Number.isFinite(maxPrice)) where = sql`${where} and p.price <= ${maxPrice}`;
    if (minRating !== null && Number.isFinite(minRating)) where = sql`${where} and p.rating_avg >= ${minRating}`;
    if (inStock) where = sql`${where} and p.stock > 0`;
    if (onSale) where = sql`${where} and ${activeDealWhere}`;

    let order = sql`order by p.rating_count desc, p.rating_avg desc, p.created_at desc`;
    if (sortKey === "price-asc") order = sql`order by p.price asc`;
    else if (sortKey === "price-desc") order = sql`order by p.price desc`;
    else if (sortKey === "rating") order = sql`order by p.rating_avg desc, p.rating_count desc`;
    else if (sortKey === "newest") order = sql`order by p.created_at desc`;
    else if (sortKey === "discount")
      order = sql`order by case when p.compare_at_price > p.price and (p.deal_ends_at is null or p.deal_ends_at > now()) then (p.compare_at_price - p.price) / p.compare_at_price else 0 end desc, p.rating_count desc`;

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
    ok(res, { items, total, page: pg.page, pageSize: pg.pageSize });
  }));

  app.get("/api/v1/brands", wrap(async (_req, res) => {
    const rows = await sql`
      select brand, count(*)::int as products_count from products
      where is_active = true and approval_status = 'approved' and brand is not null and brand <> ''
      group by brand order by products_count desc, brand asc limit 200`;
    ok(res, { brands: rows });
  }));

  // Header search suggestions: products + matching categories + matching brands.
  app.get("/api/v1/search/suggest", wrap(async (req, res) => {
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
    ok(res, { product, reviews, review_summary: { total, distribution } });
  }));

  app.post("/api/v1/products/:id/reviews", requireAuth, wrap(async (req, res) => {
    const input = parse(reviewSchema, req.body);
    const [product] = await sql`select id from products where id = ${req.params.id} and is_active = true and approval_status = 'approved'`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    const [review] = await sql.begin(async (tx) => {
      const inserted = await tx`
        insert into reviews (product_id, user_id, rating, comment)
        values (${req.params.id}, ${req.user!.id}, ${input.rating}, ${input.comment ?? null})
        returning *`;
      await tx`
        update products set
          rating_avg = (select coalesce(avg(rating), 0) from reviews where product_id = ${req.params.id}),
          rating_count = (select count(*)::int from reviews where product_id = ${req.params.id})
        where id = ${req.params.id}`;
      return inserted;
    });
    ok(res, { review }, 201);
  }));

  // ------------------------------------------------------------ seller
  app.post("/api/v1/seller/apply", requireAuth, wrap(async (req, res) => {
    const input = parse(sellerApplySchema, req.body);
    const [existing] = await sql`select id from sellers where user_id = ${req.user!.id}`;
    if (existing) return fail(res, 409, "ALREADY_SELLER", "You already have a seller application");
    let slug = slugify(input.shopName) || "shop";
    for (let i = 2; ; i++) {
      const [taken] = await sql`select id from sellers where slug = ${slug}`;
      if (!taken) break;
      slug = `${slugify(input.shopName)}-${i}`;
    }
    const [seller] = await sql`
      insert into sellers (user_id, shop_name, slug, phone, location, description)
      values (${req.user!.id}, ${input.shopName}, ${slug}, ${input.phone}, ${input.location ?? null}, ${input.description ?? null})
      returning *`;
    ok(res, { seller }, 201);
  }));

  app.get("/api/v1/seller/me", requireAuth, wrap(async (req, res) => {
    const [seller] = await sql`select * from sellers where user_id = ${req.user!.id}`;
    if (!seller) return fail(res, 404, "NOT_FOUND", "No seller profile");
    ok(res, { seller });
  }));

  app.get("/api/v1/seller/products", requireRole("seller"), wrap(async (req, res) => {
    const [seller] = await sql`select id, status from sellers where user_id = ${req.user!.id}`;
    if (!seller) return fail(res, 404, "NOT_FOUND", "No seller profile");
    const rows = await sql`
      select p.*, c.name as category_name from products p
      join categories c on c.id = p.category_id
      where p.seller_id = ${seller.id} order by p.created_at desc`;
    ok(res, { items: rows, seller_status: seller.status });
  }));

  app.post("/api/v1/seller/products", requireRole("seller"), wrap(async (req, res) => {
    const input = parse(productCreateSchema, req.body);
    const [seller] = await sql`select id, status from sellers where user_id = ${req.user!.id}`;
    if (!seller) return fail(res, 404, "NOT_FOUND", "No seller profile");
    if (seller.status !== "approved") return fail(res, 403, "SELLER_NOT_APPROVED", "Seller account is not approved yet");
    const [cat] = await sql`select id from categories where id = ${input.categoryId}`;
    if (!cat) return fail(res, 400, "INVALID_CATEGORY", "Category not found");
    let slug = slugify(input.name) || "product";
    for (let i = 2; ; i++) {
      const [taken] = await sql`select id from products where slug = ${slug}`;
      if (!taken) break;
      slug = `${slugify(input.name)}-${i}`;
    }
    const [product] = await sql`
      insert into products (seller_id, category_id, name, slug, brand, description, price, compare_at_price, stock, image_urls, specs, approval_status)
      values (${seller.id}, ${input.categoryId}, ${input.name}, ${slug}, ${input.brand ?? null}, ${input.description ?? null},
              ${input.price}, ${input.compareAtPrice ?? null}, ${input.stock}, ${input.imageUrls ?? []}, ${sql.json((input.specs ?? {}) as never)}, 'pending')
      returning *`;
    ok(res, { product }, 201);
  }));

  app.patch("/api/v1/seller/products/:id", requireRole("seller"), wrap(async (req, res) => {
    const input = parse(productCreateSchema.partial(), req.body);
    const [seller] = await sql`select id from sellers where user_id = ${req.user!.id}`;
    const [cur] = await sql`select * from products where id = ${req.params.id} and seller_id = ${seller?.id ?? null}`;
    if (!cur) return fail(res, 404, "NOT_FOUND", "Product not found");
    const [product] = await sql`
      update products set
        name = ${input.name ?? cur.name},
        brand = ${input.brand !== undefined ? input.brand : cur.brand},
        description = ${input.description !== undefined ? input.description : cur.description},
        price = ${input.price ?? cur.price},
        compare_at_price = ${input.compareAtPrice !== undefined ? input.compareAtPrice : cur.compare_at_price},
        stock = ${input.stock ?? cur.stock},
        category_id = ${input.categoryId ?? cur.category_id},
        image_urls = ${input.imageUrls ?? cur.image_urls},
        specs = ${input.specs !== undefined ? sql.json(input.specs as never) : cur.specs}
      where id = ${cur.id} returning *`;
    ok(res, { product });
  }));

  app.patch("/api/v1/seller/products/:id/stock", requireRole("seller"), wrap(async (req, res) => {
    const input = parse(z.object({ stock: z.number().int().min(0) }), req.body);
    const [seller] = await sql`select id from sellers where user_id = ${req.user!.id}`;
    const [product] = await sql`
      update products set stock = ${input.stock}
      where id = ${req.params.id} and seller_id = ${seller?.id ?? null} returning *`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    ok(res, { product });
  }));

  app.delete("/api/v1/seller/products/:id", requireRole("seller"), wrap(async (req, res) => {
    const [seller] = await sql`select id from sellers where user_id = ${req.user!.id}`;
    const rows = await sql`
      update products set is_active = false
      where id = ${req.params.id} and seller_id = ${seller?.id ?? null} returning id`;
    if (!rows.length) return fail(res, 404, "NOT_FOUND", "Product not found");
    ok(res, { deleted: true });
  }));

  // ------------------------------------------------------------ admin
  app.get("/api/v1/admin/sellers", requireRole("admin"), wrap(async (_req, res) => {
    const rows = await sql`
      select s.*, u.name as user_name, u.email as user_email
      from sellers s join users u on u.id = s.user_id order by s.created_at desc`;
    ok(res, { items: rows });
  }));

  app.patch("/api/v1/admin/sellers/:id", requireRole("admin"), wrap(async (req, res) => {
    const input = parse(z.object({ status: z.enum(["pending", "approved", "suspended"]) }), req.body);
    const [seller] = await sql.begin(async (tx) => {
      const updated = await tx`update sellers set status = ${input.status} where id = ${req.params.id} returning *`;
      if (updated.length) {
        await tx`update users set role = ${input.status === "approved" ? "seller" : "customer"} where id = ${updated[0].user_id}`;
      }
      return updated;
    });
    if (!seller) return fail(res, 404, "NOT_FOUND", "Seller not found");
    ok(res, { seller });
  }));

  app.get("/api/v1/admin/products", requireRole("admin"), wrap(async (req, res) => {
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

  app.get("/api/v1/admin/products/:id", requireRole("admin"), wrap(async (req, res) => {
    const [product] = await sql`
      select p.*, c.name as category_name, c.slug as category_slug, s.shop_name as seller_shop_name
      from products p join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      where p.id = ${req.params.id}`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    ok(res, { product });
  }));

  app.patch("/api/v1/admin/products/:id", requireRole("admin"), wrap(async (req, res) => {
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
  app.get("/api/v1/admin/banners", requireRole("admin"), wrap(async (_req, res) => {
    const banners = await sql`select * from banners order by placement asc, sort_order asc, created_at desc`;
    ok(res, { banners });
  }));

  app.post("/api/v1/admin/banners", requireRole("admin"), wrap(async (req, res) => {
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

  app.patch("/api/v1/admin/banners/:id", requireRole("admin"), wrap(async (req, res) => {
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

  app.delete("/api/v1/admin/banners/:id", requireRole("admin"), wrap(async (req, res) => {
    const [banner] = await sql`delete from banners where id = ${req.params.id} returning id`;
    if (!banner) return fail(res, 404, "NOT_FOUND", "Banner not found");
    ok(res, { id: banner.id });
  }));

  app.get("/api/v1/admin/stats", requireRole("admin"), wrap(async (_req, res) => {
    const [users] = await sql`select count(*)::int as total from users`;
    const [products] = await sql`select count(*)::int as total from products`;
    const [pendingSellers] = await sql`select count(*)::int as total from sellers where status = 'pending'`;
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
      products: products.total,
      pending_sellers: pendingSellers.total,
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
    const sellersCount = new Set(items.map((i) => i.seller_id)).size;
    const deliveryFee = subtotal === 0 || subtotal >= 50000 ? 0 : 60 * sellersCount;
    return { items, subtotal, deliveryFee, total: subtotal + deliveryFee, sellersCount };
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
    })
    .refine((v) => v.addressId || v.shippingAddress, { message: "addressId or shippingAddress is required" });

  app.post("/api/v1/checkout", requireAuth, wrap(async (req, res) => {
    const input = parse(checkoutSchema, req.body);
    let shipping: unknown;
    if (input.addressId) {
      const [addr] = await sql`select * from addresses where id = ${input.addressId} and user_id = ${req.user!.id}`;
      if (!addr) return fail(res, 404, "NOT_FOUND", "Address not found");
      shipping = addr;
    } else {
      shipping = input.shippingAddress;
    }
    const cart = await cartFor(req.user!.id);
    if (!cart.items.length) return fail(res, 400, "EMPTY_CART", "Your cart is empty");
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
    const order = await sql.begin(async (tx) => {
      for (const item of cart.items as Array<{ product_id: string; quantity: number; name: string }>) {
        const [upd] = await tx`
          update products set stock = stock - ${item.quantity}
          where id = ${item.product_id} and stock >= ${item.quantity} returning id`;
        if (!upd) throw httpError(409, "INSUFFICIENT_STOCK", `Insufficient stock for ${item.name}`);
      }
      const [created] = await tx`
        insert into orders (order_number, user_id, shipping_address, subtotal, delivery_fee, total, payment_status)
        values (${orderNumber}, ${req.user!.id}, ${tx.json(shipping as never)}, ${cart.subtotal}, ${cart.deliveryFee}, ${cart.total}, 'unpaid')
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
      return created;
    });
    let payment;
    try {
      payment = await createPaymentIntent({ id: order.id, orderNumber, total: Number(cart.total) });
    } catch (err) {
      return fail(res, 502, "PAYMENT_FAILED", `Order ${orderNumber} created (${order.id}) but payment could not be initiated: ${(err as Error).message}`);
    }
    ok(res, { order: await loadOrder(order.id), payment }, 201);
  }));

  app.post("/api/v1/payments/mock/confirm", requireAuth, wrap(async (req, res) => {
    if (paymentMode() !== "mock") return fail(res, 403, "MOCK_DISABLED", "Mock payments are disabled when Stripe is configured");
    const input = parse(z.object({ orderId: z.string().uuid() }), req.body);
    const [order] = await sql`select * from orders where id = ${input.orderId}`;
    if (!order || (order.user_id !== req.user!.id && req.user!.role !== "admin")) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    const paid = await confirmOrderPaid(order.id);
    if (!paid) return fail(res, 409, "NOT_PAYABLE", "Order cannot be marked paid in its current state");
    ok(res, { order: await loadOrder(order.id) });
  }));

  app.get("/api/v1/orders", requireAuth, wrap(async (req, res) => {
    const rows = await sql`select id from orders where user_id = ${req.user!.id} order by created_at desc limit 50`;
    const orders = [];
    for (const r of rows) orders.push(await loadOrder(r.id));
    ok(res, { orders });
  }));

  app.get("/api/v1/orders/:id", requireAuth, wrap(async (req, res) => {
    const order = await loadOrder(req.params.id);
    if (!order || (order.user_id !== req.user!.id && req.user!.role !== "admin")) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    ok(res, { order });
  }));

  app.post("/api/v1/orders/:id/sync-payment", requireAuth, wrap(async (req, res) => {
    const order = await loadOrder(req.params.id);
    if (!order || (order.user_id !== req.user!.id && req.user!.role !== "admin")) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    if (order.payment_status === "unpaid" && order.payment_provider === "stripe") {
      await syncStripePayment({
        id: String(order.id),
        payment_ref: (order.payment_ref as string | null) ?? null,
        total: Number(order.total),
        payment_status: String(order.payment_status),
      });
    }
    ok(res, { order: await loadOrder(order.id) });
  }));

  app.post("/api/v1/orders/:id/cancel", requireAuth, wrap(async (req, res) => {
    const existing = await loadOrder(req.params.id);
    if (!existing || (existing.user_id !== req.user!.id && req.user!.role !== "admin")) {
      return fail(res, 404, "NOT_FOUND", "Order not found");
    }
    const subs = existing.sub_orders as DbRow[];
    if (!subs.every((s) => ["placed", "confirmed"].includes(String(s.status)))) {
      return fail(res, 409, "TOO_LATE_TO_CANCEL", "Orders already packed/shipped cannot be cancelled");
    }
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
    });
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

  app.get("/api/v1/seller/orders", requireRole("seller"), wrap(async (req, res) => {
    const [seller] = await sql`select id from sellers where user_id = ${req.user!.id}`;
    if (!seller) return fail(res, 404, "NOT_FOUND", "No seller profile");
    const subs = await sql`
      select so.*, o.order_number, o.user_id as buyer_id, o.payment_status as order_payment_status,
             o.total as order_total, o.created_at as order_created_at, u.email as buyer_email
      from sub_orders so
      join orders o on o.id = so.order_id
      join users u on u.id = o.user_id
      where so.seller_id = ${seller.id} order by so.created_at desc limit 100`;
    for (const sub of subs) {
      (sub as Record<string, unknown>).items = await sql`
        select * from order_items where sub_order_id = ${sub.id} order by created_at asc`;
    }
    ok(res, { items: subs });
  }));

  app.patch("/api/v1/seller/orders/:id/status", requireRole("seller"), wrap(async (req, res) => {
    const input = parse(
      z.object({
        status: z.enum(["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"]),
        trackingCode: z.string().trim().max(120).nullable().optional(),
        courier: z.string().trim().max(120).nullable().optional(),
      }),
      req.body,
    );
    const [seller] = await sql`select id from sellers where user_id = ${req.user!.id}`;
    const [cur] = await sql`select * from sub_orders where id = ${req.params.id} and seller_id = ${seller?.id ?? null}`;
    if (!cur) return fail(res, 404, "NOT_FOUND", "Sub-order not found");
    const allowed = SUB_ORDER_FLOW[cur.status] ?? [];
    if (input.status !== cur.status && !allowed.includes(input.status)) {
      return fail(res, 400, "INVALID_TRANSITION", `Cannot move ${cur.status} → ${input.status}`);
    }
    const [sub] = await sql`
      update sub_orders set
        status = ${input.status},
        tracking_code = ${input.trackingCode !== undefined ? input.trackingCode : cur.tracking_code},
        courier = ${input.courier !== undefined ? input.courier : cur.courier}
      where id = ${cur.id} returning *`;
    ok(res, { sub_order: sub });
  }));

  app.get("/api/v1/admin/orders", requireRole("admin"), wrap(async (_req, res) => {
    const rows = await sql`
      select o.*, u.email as buyer_email, u.name as buyer_name
      from orders o join users u on u.id = o.user_id
      order by o.created_at desc limit 100`;
    ok(res, { items: rows });
  }));

  // ------------------------------------------------------------ Build Advisor (Phase 3)
  const COMPONENT_SLUGS = ["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"];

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

  async function loadBuild(id: string): Promise<DbRow | null> {
    const [build] = (await sql`select * from builds where id = ${id}`) as unknown as DbRow[];
    if (!build) return null;
    const items = await sql`
      select bi.*, p.name as product_name, p.slug as product_slug, p.brand, p.image_urls, p.specs, p.stock,
             c.slug as category_slug, c.name as category_name
      from build_items bi
      join products p on p.id = bi.product_id
      join categories c on c.id = p.category_id
      where bi.build_id = ${id}`;
    return { ...build, items };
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

  app.post("/api/v1/builds/extract", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ text: z.string().trim().min(3).max(2000) }), req.body);
    const provider = getIntentProvider();
    const started = Date.now();
    try {
      const result = await provider.extractIntent(input.text);
      await sql`
        insert into ai_runs (stage, model, prompt_version, raw_output, schema_ok, latency_ms)
        values ('intent_extraction', ${result.model}, ${PROMPT_VERSION}, ${sql.json(result.raw as never)}, true, ${result.latencyMs})`;
      ok(res, {
        intent: result.intent,
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
        promptVersion: PROMPT_VERSION,
        fallback: false,
      });
    } catch (err) {
      await sql`
        insert into ai_runs (stage, model, prompt_version, raw_output, schema_ok, latency_ms)
        values ('intent_extraction', ${provider.model}, ${PROMPT_VERSION}, ${sql.json({ error: String(err) } as never)}, false, ${Date.now() - started})`;
      ok(res, {
        intent: null,
        provider: provider.name,
        model: provider.model,
        latencyMs: Date.now() - started,
        promptVersion: PROMPT_VERSION,
        fallback: true,
        message: "AI extraction unavailable — please use the guided form.",
      });
    }
  }));

  const buildCreateSchema = z.object({
    title: z.string().trim().max(160).optional(),
    promptText: z.string().trim().max(2000).optional(),
    model: z.string().trim().max(120).optional(),
    promptVersion: z.string().trim().max(40).optional(),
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

    let slug = `${slugify(input.title || `pc-build-${input.intent.primaryUse ?? "general"}`) || "pc-build"}-${randomUUID().slice(0, 6)}`;
    for (let i = 0; i < 5; i++) {
      const [taken] = await sql`select id from builds where public_slug = ${slug}`;
      if (!taken) break;
      slug = `${slug}-${randomUUID().slice(0, 4)}`;
    }
    const rationale = Object.entries(result.reasons).map(([c, r]) => `${c}: ${r}`).join("\n");
    const build = await sql.begin(async (tx) => {
      const [created] = await tx`
        insert into builds (user_id, public_slug, title, prompt_text, intent, rationale, warnings, total_price, model, prompt_version, is_public)
        values (${req.user!.id}, ${slug}, ${input.title ?? null}, ${input.promptText ?? null},
                ${tx.json(input.intent as never)}, ${rationale}, ${tx.json(result.warnings as never)},
                ${result.total}, ${input.model ?? null}, ${input.promptVersion ?? PROMPT_VERSION}, false)
        returning *`;
      for (const [cat, part] of Object.entries(result.items)) {
        if (!part) continue;
        await tx`
          insert into build_items (build_id, category_id, product_id, price_snapshot, reason)
          values (${created.id}, ${categoryIdByPart.get(part.id)!}, ${part.id}, ${part.price}, ${result.reasons[cat] ?? null})`;
      }
      await tx`
        insert into ai_runs (build_id, stage, model, prompt_version, schema_ok)
        values (${created.id}, 'build', ${input.model ?? null}, ${input.promptVersion ?? PROMPT_VERSION}, true)`;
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
        is_public = ${input.isPublic ?? cur.is_public}
      where id = ${cur.id} returning *`;
    ok(res, { build: await loadBuild(build.id) });
  }));

  app.delete("/api/v1/builds/:id", requireAuth, wrap(async (req, res) => {
    const rows = await sql`delete from builds where id = ${req.params.id} and user_id = ${req.user!.id} returning id`;
    if (!rows.length) return fail(res, 404, "NOT_FOUND", "Build not found");
    ok(res, { deleted: true });
  }));

  function buildParts(build: DbRow): Record<string, PartProduct> {
    const parts: Record<string, PartProduct> = {};
    for (const item of build.items as DbRow[]) {
      parts[String(item.category_slug)] = {
        id: String(item.product_id),
        name: String(item.product_name),
        slug: item.product_slug as string | undefined,
        brand: (item.brand as string | null) ?? null,
        price: Number(item.price_snapshot),
        stock: Number(item.stock),
        category: String(item.category_slug),
        specs: (item.specs ?? {}) as Record<string, unknown>,
        imageUrl: ((item.image_urls as string[] | undefined)?.[0] ?? null) as string | null,
      };
    }
    return parts;
  }

  function gpuRequired(build: DbRow): boolean {
    const intent = (build.intent ?? {}) as { primaryUse?: string | null };
    return ["gaming", "editing", "streaming", "3d"].includes(intent.primaryUse ?? "general");
  }

  app.post("/api/v1/builds/:id/swap-options", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ category: z.string().min(1) }), req.body);
    if (!COMPONENT_SLUGS.includes(input.category)) {
      return fail(res, 400, "INVALID_CATEGORY", `Category must be one of ${COMPONENT_SLUGS.join(", ")}`);
    }
    const build = await loadBuild(req.params.id);
    if (!build || build.user_id !== req.user!.id) return fail(res, 404, "NOT_FOUND", "Build not found");
    const parts = buildParts(build);
    const current = parts[input.category];
    const intent = (build.intent ?? {}) as { budgetBdt?: number | null };
    const rows = (await sql`
      select p.*, c.slug as category_slug
      from products p join categories c on c.id = p.category_id
      where p.is_active = true and p.approval_status = 'approved' and p.stock > 0 and c.slug = ${input.category}`) as unknown as DbRow[];
    const options = [];
    for (const row of rows) {
      const cand = productLike(row);
      if (current && cand.id === current.id) continue;
      const trial = { ...parts, [input.category]: cand };
      const check = validateBuild(trial, { requireGpu: gpuRequired(build), budgetBdt: intent.budgetBdt ?? null });
      if (check.ok) {
        options.push({
          product: { id: cand.id, name: cand.name, slug: cand.slug, brand: cand.brand, price: cand.price, stock: cand.stock, imageUrl: cand.imageUrl },
          priceDelta: current ? cand.price - current.price : cand.price,
        });
      }
    }
    options.sort((a, b) => Math.abs(a.priceDelta) - Math.abs(b.priceDelta));
    ok(res, { options: options.slice(0, 10) });
  }));

  app.post("/api/v1/builds/:id/swap", requireAuth, wrap(async (req, res) => {
    const input = parse(z.object({ category: z.string().min(1), productId: z.string().uuid() }), req.body);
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
    const trial = { ...parts, [input.category]: cand };
    const check = validateBuild(trial, { requireGpu: gpuRequired(build), budgetBdt: intent.budgetBdt ?? null });
    if (!check.ok) return fail(res, 400, "RIGCHECK_FAILED", check.errors.join("; "));
    await sql.begin(async (tx) => {
      await tx`delete from build_items where build_id = ${build.id} and category_id = ${row.category_id}`;
      await tx`
        insert into build_items (build_id, category_id, product_id, price_snapshot, reason)
        values (${build.id}, ${row.category_id}, ${cand.id}, ${cand.price}, 'Swapped by user')`;
      await tx`update builds set total_price = ${totalOf(trial)} where id = ${build.id}`;
    });
    ok(res, { build: await loadBuild(build.id) });
  }));

  app.post("/api/v1/builds/:id/add-to-cart", requireAuth, wrap(async (req, res) => {
    const build = await loadBuild(req.params.id);
    if (!build || build.user_id !== req.user!.id) return fail(res, 404, "NOT_FOUND", "Build not found");
    const items = build.items as DbRow[];
    await sql.begin(async (tx) => {
      for (const item of items) {
        const [existing] = await tx`select quantity from cart_items where user_id = ${req.user!.id} and product_id = ${item.product_id}`;
        const nextQty = (existing?.quantity ?? 0) + 1;
        if (nextQty > Number(item.stock)) {
          throw httpError(409, "INSUFFICIENT_STOCK", `Only ${item.stock} in stock for ${item.product_name}`);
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
