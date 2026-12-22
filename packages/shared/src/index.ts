import { z } from "zod";

export const CURRENCY = "BDT" as const;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export type ApiSuccess<T> = { ok: true; data: T };
export type ApiFailure = { ok: false; error: { code: string; message: string } };
export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const addressSchema = z.object({
  label: z.string().trim().max(60).optional(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(24),
  street: z.string().trim().min(3).max(240),
  city: z.string().trim().min(2).max(80),
  district: z.string().trim().max(80).optional(),
  postalCode: z.string().trim().max(16).optional(),
  isDefault: z.boolean().optional(),
});
export type AddressInput = z.infer<typeof addressSchema>;

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

export const productCreateSchema = z.object({
  name: z.string().trim().min(3).max(240),
  brand: z.string().trim().max(120).optional(),
  description: z.string().trim().max(10000).optional(),
  price: z.coerce.number().positive(),
  compareAtPrice: z.coerce.number().positive().optional(),
  stock: z.coerce.number().int().min(0).default(0),
  categoryId: z.string().uuid(),
  imageUrls: z.array(z.string().url()).max(8).optional(),
  specs: z.record(z.string(), z.unknown()).optional(),
});
export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const sellerApplySchema = z.object({
  shopName: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(24),
  location: z.string().trim().max(160).optional(),
  description: z.string().trim().max(2000).optional(),
});
export type SellerApplyInput = z.infer<typeof sellerApplySchema>;

export const intentSchema = z.object({
  budgetBdt: z.number().int().positive().nullable().default(null),
  primaryUse: z
    .enum(["gaming", "editing", "coding", "office", "streaming", "3d", "general"])
    .nullable()
    .default(null),
  target: z.string().trim().max(40).nullable().default(null),
  brands: z.array(z.string().trim().max(60)).default([]),
  avoidBrands: z.array(z.string().trim().max(60)).default([]),
  formFactor: z.enum(["ATX", "mATX", "ITX"]).nullable().default(null),
  color: z.string().trim().max(30).nullable().default(null),
  notes: z.string().trim().max(500).nullable().default(null),
  confidence: z.number().min(0).max(1).default(0.5),
  missingFields: z.array(z.string()).default([]),
});
export type Intent = z.infer<typeof intentSchema>;

// Storefront merchandising (admin-managed banners shown on the home page & top strip)
export const BANNER_PLACEMENTS = ["home_hero", "home_promo", "top_strip"] as const;
export const BANNER_THEMES = ["board", "copper", "silkscreen", "ink"] as const;

const bannerFieldsSchema = z.object({
  placement: z.enum(BANNER_PLACEMENTS),
  badge: z.string().trim().max(40).nullable().optional(),
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(400).nullable().optional(),
  imageUrl: z
    .union([z.string().trim().url().max(1200), z.literal("")])
    .nullable()
    .optional(),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaHref: z
    .string()
    .trim()
    .max(400)
    .regex(/^(\/|https?:\/\/)/, "Use a path starting with / or a full URL")
    .nullable()
    .optional(),
  secondaryCtaLabel: z.string().trim().max(40).nullable().optional(),
  secondaryCtaHref: z
    .string()
    .trim()
    .max(400)
    .regex(/^(\/|https?:\/\/)/, "Use a path starting with / or a full URL")
    .nullable()
    .optional(),
  theme: z.enum(BANNER_THEMES),
  sortOrder: z.coerce.number().int().min(0).max(999),
  isActive: z.boolean(),
  startsAt: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Invalid start date")
    .nullable()
    .optional(),
  endsAt: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Invalid end date")
    .nullable()
    .optional(),
});

export const bannerCreateSchema = bannerFieldsSchema.extend({
  placement: z.enum(BANNER_PLACEMENTS).default("home_hero"),
  theme: z.enum(BANNER_THEMES).default("board"),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});
export const bannerUpdateSchema = bannerFieldsSchema.partial();

export type BannerCreateInput = z.infer<typeof bannerCreateSchema>;
export type BannerUpdateInput = z.infer<typeof bannerUpdateSchema>;
export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number];
export type BannerTheme = (typeof BANNER_THEMES)[number];
