/** Tiny event bus so the header cart badge stays in sync without a state library. */

export const CART_EVENT = "rigbd:cart-change";

export interface CartChangeDetail {
  count: number;
}

interface CartLike {
  items?: Array<{ quantity?: number | string }>;
}

export function cartCountOf(cart: CartLike | null | undefined): number {
  if (!cart?.items) return 0;
  return cart.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
}

export function emitCartChange(cart: CartLike | null): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CartChangeDetail>(CART_EVENT, { detail: { count: cartCountOf(cart) } }));
}

export function emitCartCount(count: number): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CartChangeDetail>(CART_EVENT, { detail: { count } }));
}

export function onCartChange(handler: (count: number) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<CartChangeDetail>).detail;
    if (detail && typeof detail.count === "number") handler(detail.count);
  };
  window.addEventListener(CART_EVENT, listener);
  return () => window.removeEventListener(CART_EVENT, listener);
}
