import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { depthInBand } from "../src/depth";

/**
 * BUILD.md §5.4 #7: the TypeScript mirror must match Solidity exactly.
 * Vectors come from contracts/test/unit/DepthVectors.t.sol (`forge test` rewrites them).
 */
type Vector = {
  sqrtPriceX96: string;
  tick: number;
  tickLower: number;
  tickUpper: number;
  liquidity: string;
  bandTicks: number;
  quoteIsCurrency1: boolean;
  below: string;
  above: string;
};

const vectors: Vector[] = readFileSync(fileURLToPath(new URL("./depth.vectors.jsonl", import.meta.url)), "utf8")
  .split("\n")
  .filter((l) => l.trim() !== "")
  .map((l) => JSON.parse(l));

describe("depthInBand mirrors DepthMath.sol", () => {
  it("has the full vector set", () => {
    expect(vectors.length).toBe(1000);
  });

  it("matches Solidity on every vector, both sides", () => {
    const mismatches: string[] = [];
    vectors.forEach((v, i) => {
      const [below, above] = depthInBand(
        BigInt(v.sqrtPriceX96),
        v.tick,
        v.tickLower,
        v.tickUpper,
        BigInt(v.liquidity),
        v.bandTicks,
        v.quoteIsCurrency1
      );
      if (below.toString() !== v.below) mismatches.push(`#${i} below: ts ${below} sol ${v.below}`);
      if (above.toString() !== v.above) mismatches.push(`#${i} above: ts ${above} sol ${v.above}`);
    });
    expect(mismatches.slice(0, 5), `${mismatches.length} mismatches`).toEqual([]);
  });
});
