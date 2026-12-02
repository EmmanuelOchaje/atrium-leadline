/**
 * Tick and price utilities for Leadline
 */

export const MIN_TICK = -887272;
export const MAX_TICK = 887272;
/** TickMath.MIN_SQRT_PRICE / MAX_SQRT_PRICE in v4-core: sqrtPriceAtTick(MIN_TICK / MAX_TICK). */
export const MIN_SQRT_RATIO = 4295128739n;
export const MAX_SQRT_RATIO = 1461446703485210103287273052203988822378723970342n;

/**
 * Calculate sqrtPrice at a given tick
 * Based on Uniswap v4 TickMath
 */
export function getSqrtPriceAtTick(tick: number): bigint {
  if (tick < MIN_TICK || tick > MAX_TICK) {
    throw new Error("Tick out of bounds");
  }

  const absTick = tick < 0 ? -tick : tick;

  // Exact port of v4-core TickMath.getSqrtPriceAtTick (lib/v4-core/src/libraries/TickMath.sol):
  // Q128.128 product of 1/sqrt(1.0001^(2^i)) for each set bit, constants copied verbatim.
  let price = (absTick & 0x1) !== 0 ? 0xfffcb933bd6fad37aa2d162d1a594001n : 1n << 128n;
  for (const [bit, c] of TICK_CONSTANTS) {
    if ((absTick & bit) !== 0) price = (price * c) >> 128n;
  }

  // if (tick > 0) price = type(uint256).max / price;
  if (tick > 0) price = UINT256_MAX / price;

  // Q128.128 -> Q128.96, rounding up (so getTickAtSqrtPrice stays consistent).
  return (price + 0xffffffffn) >> 32n;
}

const UINT256_MAX = (1n << 256n) - 1n;

const TICK_CONSTANTS: [number, bigint][] = [
  [0x2, 0xfff97272373d413259a46990580e213an],
  [0x4, 0xfff2e50f5f656932ef12357cf3c7fdccn],
  [0x8, 0xffe5caca7e10e4e61c3624eaa0941cd0n],
  [0x10, 0xffcb9843d60f6159c9db58835c926644n],
  [0x20, 0xff973b41fa98c081472e6896dfb254c0n],
  [0x40, 0xff2ea16466c96a3843ec78b326b52861n],
  [0x80, 0xfe5dee046a99a2a811c461f1969c3053n],
  [0x100, 0xfcbe86c7900a88aedcffc83b479aa3a4n],
  [0x200, 0xf987a7253ac413176f2b074cf7815e54n],
  [0x400, 0xf3392b0822b70005940c7a398e4b70f3n],
  [0x800, 0xe7159475a2c29b7443b29c7fa6e889d9n],
  [0x1000, 0xd097f3bdfd2022b8845ad8f792aa5825n],
  [0x2000, 0xa9f746462d870fdf8a65dc1f90e061e5n],
  [0x4000, 0x70d869a156d2a1b890bb3df62baf32f7n],
  [0x8000, 0x31be135f97d08fd981231505542fcfa6n],
  [0x10000, 0x9aa508b5b7a84e1c677de54f3e99bc9n],
  [0x20000, 0x5d6af8dedb81196699c329225ee604n],
  [0x40000, 0x2216e584f5fa1ea926041bedfe98n],
  [0x80000, 0x48a170391f7dc42444e8fa2n],
];


/**
 * Greatest tick whose sqrt price is <= sqrtPrice, matching v4-core
 * TickMath.getTickAtSqrtPrice. Binary search over the exact getSqrtPriceAtTick.
 */
export function getTickAtSqrtPrice(sqrtPrice: bigint): number {
  if (sqrtPrice < MIN_SQRT_RATIO || sqrtPrice >= MAX_SQRT_RATIO) {
    throw new Error("sqrtPrice out of bounds");
  }
  let lo = MIN_TICK;
  let hi = MAX_TICK;

  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (getSqrtPriceAtTick(mid) <= sqrtPrice) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  return lo;
}

/**
 * Convert percentage band to ticks
 * Example: ±2% = ln(1.02) / ln(1.0001) ≈ 198 ticks
 */
export function pctToTicks(pct: number): number {
  const ratio = 1 + pct / 100;
  const ticks = Math.log(ratio) / Math.log(1.0001);
  return Math.round(ticks);
}

/**
 * Align a tick down to the nearest multiple of spacing
 */
export function alignDown(tick: number, spacing: number): number {
  if (tick >= 0) {
    return Math.floor(tick / spacing) * spacing;
  } else {
    return -Math.ceil(-tick / spacing) * spacing;
  }
}

/**
 * Align a tick up to the nearest multiple of spacing
 */
export function alignUp(tick: number, spacing: number): number {
  if (tick >= 0) {
    return Math.ceil(tick / spacing) * spacing;
  } else {
    return -Math.floor(-tick / spacing) * spacing;
  }
}

/**
 * Convert tick to price (token1 per token0)
 * accounting for decimals
 */
export function tickToPrice(
  tick: number,
  decimal0: number,
  decimal1: number
): string {
  const sqrtPrice = getSqrtPriceAtTick(tick);
  const decimals = 1n << 96n;

  // Price = (sqrtPrice / 2^96)^2 * 10^(decimals0 - decimals1)
  const priceBig = (sqrtPrice * sqrtPrice) / (decimals * decimals);
  const decimalAdjust = BigInt(10 ** (decimal1 - decimal0));

  const price = priceBig * decimalAdjust;
  return price.toString();
}

/**
 * Format a price for display
 */
export function formatPrice(price: bigint | number, decimals = 4): string {
  if (typeof price === "number") {
    price = BigInt(Math.floor(price));
  }

  const priceNum = Number(price);
  if (priceNum < 0.0001) {
    return priceNum.toExponential(2);
  }

  return priceNum.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
