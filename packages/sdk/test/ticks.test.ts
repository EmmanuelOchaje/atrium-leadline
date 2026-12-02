import { describe, expect, it } from "vitest";
import {
  MAX_SQRT_RATIO,
  MAX_TICK,
  MIN_SQRT_RATIO,
  MIN_TICK,
  alignDown,
  alignUp,
  getSqrtPriceAtTick,
  getTickAtSqrtPrice,
  pctToTicks,
} from "../src/ticks";

describe("getSqrtPriceAtTick matches v4-core TickMath", () => {
  it("tick 0 is exactly 2^96", () => {
    expect(getSqrtPriceAtTick(0)).toBe(1n << 96n);
  });
  it("hits MIN_SQRT_PRICE and MAX_SQRT_PRICE at the tick limits", () => {
    expect(getSqrtPriceAtTick(MIN_TICK)).toBe(MIN_SQRT_RATIO);
    expect(getSqrtPriceAtTick(MAX_TICK)).toBe(MAX_SQRT_RATIO);
  });
  it("is strictly increasing", () => {
    for (const t of [-300000, -1000, -1, 0, 1, 1000, 300000]) {
      expect(getSqrtPriceAtTick(t + 1)).toBeGreaterThan(getSqrtPriceAtTick(t));
    }
  });
  it("rejects ticks outside the range", () => {
    expect(() => getSqrtPriceAtTick(MAX_TICK + 1)).toThrow();
  });
});

describe("getTickAtSqrtPrice", () => {
  it("round-trips exact tick prices", () => {
    for (const t of [MIN_TICK, -299000, -1, 0, 1, 198, 500000, MAX_TICK - 1]) {
      expect(getTickAtSqrtPrice(getSqrtPriceAtTick(t))).toBe(t);
    }
  });
  it("returns the tick below for a price between ticks", () => {
    expect(getTickAtSqrtPrice(getSqrtPriceAtTick(100) + 1n)).toBe(100);
    expect(getTickAtSqrtPrice(getSqrtPriceAtTick(-100) - 1n)).toBe(-101);
  });
});

describe("band and alignment helpers", () => {
  it("±2% is 198 ticks (BUILD.md §5.2)", () => {
    expect(pctToTicks(2)).toBe(198);
  });
  it("aligns to tick spacing", () => {
    expect(alignDown(-15, 10)).toBe(-20);
    expect(alignUp(-15, 10)).toBe(-10);
    expect(alignDown(15, 10)).toBe(10);
    expect(alignUp(15, 10)).toBe(20);
    expect(alignDown(20, 10)).toBe(20);
  });
});
