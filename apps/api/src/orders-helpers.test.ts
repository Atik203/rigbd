import { describe, expect, it } from "vitest";

import {
  canReturnAction,
  defaultReturnRefund,
  isFullyRefunded,
  isReturnStatus,
  refundExceeds,
  refundableRemaining,
  RETURN_ACTIONS,
  RETURN_TRANSITIONS,
  roundBdt,
} from "./orders-helpers";

describe("return workflow transitions", () => {
  it("allows requested → approved/rejected/cancelled only", () => {
    expect(canReturnAction("requested", "approve")).toBe(true);
    expect(canReturnAction("requested", "reject")).toBe(true);
    expect(canReturnAction("requested", "cancel")).toBe(true);
    expect(canReturnAction("requested", "receive")).toBe(false);
    expect(canReturnAction("requested", "refund")).toBe(false);
  });

  it("allows approved → received/rejected/cancelled/refunded, received → refunded, and nothing after terminal states", () => {
    expect(canReturnAction("approved", "receive")).toBe(true);
    expect(canReturnAction("approved", "refund")).toBe(true);
    expect(canReturnAction("approved", "reject")).toBe(true);
    expect(canReturnAction("approved", "approve")).toBe(false);
    expect(canReturnAction("received", "refund")).toBe(true);
    expect(canReturnAction("received", "reject")).toBe(false);
    for (const terminal of ["rejected", "refunded", "cancelled"]) {
      for (const action of RETURN_ACTIONS) expect(canReturnAction(terminal, action)).toBe(false);
    }
  });

  it("every action maps to a valid return status and validates statuses", () => {
    for (const action of RETURN_ACTIONS) {
      expect(isReturnStatus(RETURN_TRANSITIONS[action].to)).toBe(true);
      for (const from of RETURN_TRANSITIONS[action].from) expect(isReturnStatus(from)).toBe(true);
    }
    expect(isReturnStatus("requested")).toBe(true);
    expect(isReturnStatus("bogus")).toBe(false);
    expect(isReturnStatus(undefined)).toBe(false);
  });
});

describe("refund money helpers", () => {
  it("rounds BDT amounts to two decimals and ignores non-finite input", () => {
    expect(roundBdt(10.005)).toBe(10.01);
    expect(roundBdt(0.1 + 0.2)).toBe(0.3);
    expect(roundBdt(Number.NaN)).toBe(0);
  });

  it("tracks the remaining refundable balance", () => {
    expect(refundableRemaining(1000, 0)).toBe(1000);
    expect(refundableRemaining(1000, 250.5)).toBe(749.5);
    expect(refundableRemaining(1000, 1200)).toBe(0);
  });

  it("rejects refunds above the remaining balance and detects a full refund", () => {
    expect(refundExceeds(750, 1000, 250)).toBe(false);
    expect(refundExceeds(750.01, 1000, 250)).toBe(true);
    expect(refundExceeds(800, 1000, 250)).toBe(true);
    expect(isFullyRefunded(1000, 999.99)).toBe(false);
    expect(isFullyRefunded(1000, 1000)).toBe(true);
    expect(isFullyRefunded(1000, 1000.004)).toBe(true);
  });

  it("caps the default return refund at item value and remaining order balance", () => {
    expect(defaultReturnRefund(4500, 2, 10000, 0)).toBe(9000);
    expect(defaultReturnRefund(4500, 2, 10000, 8000)).toBe(2000);
    expect(defaultReturnRefund(4500.555, 1, 10000, 0)).toBe(4500.56);
  });
});
