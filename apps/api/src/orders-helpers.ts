/** Pure helpers for order money, refunds and the return-request workflow. */

export const RETURN_STATUSES = ["requested", "approved", "rejected", "received", "refunded", "cancelled"] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];
export type ReturnAction = "approve" | "reject" | "receive" | "refund" | "cancel";

export const RETURN_ACTIONS: readonly ReturnAction[] = ["approve", "reject", "receive", "refund", "cancel"];

export const RETURN_TRANSITIONS: Record<ReturnAction, { from: ReturnStatus[]; to: ReturnStatus }> = {
  approve: { from: ["requested"], to: "approved" },
  reject: { from: ["requested", "approved"], to: "rejected" },
  receive: { from: ["approved"], to: "received" },
  refund: { from: ["approved", "received"], to: "refunded" },
  cancel: { from: ["requested", "approved"], to: "cancelled" },
};

export function isReturnStatus(value: unknown): value is ReturnStatus {
  return typeof value === "string" && (RETURN_STATUSES as readonly string[]).includes(value);
}

export function canReturnAction(status: string, action: ReturnAction): boolean {
  return Boolean(RETURN_TRANSITIONS[action]?.from.includes(status as ReturnStatus));
}

/** Round BDT amounts to two decimals without float drift. */
export function roundBdt(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/** How much of the order total is still refundable after previous refunds. */
export function refundableRemaining(total: number, refunded: number): number {
  return Math.max(0, roundBdt(total - refunded));
}

export function refundExceeds(amount: number, total: number, refunded: number): boolean {
  return roundBdt(amount) > roundBdt(refundableRemaining(total, refunded)) + 0.001;
}

export function isFullyRefunded(total: number, refunded: number): boolean {
  return roundBdt(total) - roundBdt(refunded) <= 0.001;
}

/**
 * Suggested refund for a return request: item price × returned quantity, capped
 * at the remaining refundable balance of the order.
 */
export function defaultReturnRefund(itemPrice: number, quantity: number, total: number, refunded: number): number {
  return Math.min(roundBdt(itemPrice * quantity), refundableRemaining(total, refunded));
}
