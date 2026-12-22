import {
  addressSchema,
  loginSchema,
  paginationQuerySchema,
  productCreateSchema,
  registerSchema,
  reviewSchema,
  sellerApplySchema,
  slugify,
  type ApiResult,
} from "@rigbd/shared";
import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";

import { type AuthRequest, clearAuthCookie, hashPassword, requireAuth, requireRole, setAuthCookie, signToken, verifyPassword } from "./auth";
import { getDb } from "./db";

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

export function registerRoutes(app: Express): void {
  const sql = getDb();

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

    let order = sql`order by p.rating_count desc, p.rating_avg desc, p.created_at desc`;
    if (sortKey === "price-asc") order = sql`order by p.price asc`;
    else if (sortKey === "price-desc") order = sql`order by p.price desc`;
    else if (sortKey === "rating") order = sql`order by p.rating_avg desc, p.rating_count desc`;
    else if (sortKey === "newest") order = sql`order by p.created_at desc`;

    const offset = (pg.page - 1) * pg.pageSize;
    const items = await sql`
      select p.*, c.name as category_name, c.slug as category_slug, s.shop_name as seller_shop_name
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

  app.get("/api/v1/products/:slug", wrap(async (req, res) => {
    const [product] = await sql`
      select p.*, c.name as category_name, c.slug as category_slug,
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
    ok(res, { product, reviews });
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
    let where = sql`where true`;
    if (approval) where = sql`${where} and p.approval_status = ${approval}`;
    const rows = await sql`
      select p.*, c.name as category_name, s.shop_name as seller_shop_name
      from products p join categories c on c.id = p.category_id
      left join sellers s on s.id = p.seller_id
      ${where} order by p.created_at desc limit 100`;
    ok(res, { items: rows });
  }));

  app.patch("/api/v1/admin/products/:id", requireRole("admin"), wrap(async (req, res) => {
    const input = parse(z.object({ approvalStatus: z.enum(["pending", "approved", "rejected"]) }), req.body);
    const [product] = await sql`
      update products set approval_status = ${input.approvalStatus} where id = ${req.params.id} returning *`;
    if (!product) return fail(res, 404, "NOT_FOUND", "Product not found");
    ok(res, { product });
  }));

  app.get("/api/v1/admin/stats", requireRole("admin"), wrap(async (_req, res) => {
    const [users] = await sql`select count(*)::int as total from users`;
    const [products] = await sql`select count(*)::int as total from products`;
    const [pendingSellers] = await sql`select count(*)::int as total from sellers where status = 'pending'`;
    const [pendingProducts] = await sql`select count(*)::int as total from products where approval_status = 'pending'`;
    ok(res, { users: users.total, products: products.total, pending_sellers: pendingSellers.total, pending_products: pendingProducts.total });
  }));
}
