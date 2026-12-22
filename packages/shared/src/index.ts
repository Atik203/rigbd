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
