#!/usr/bin/env tsx
/**
 * Real-pool depth evidence (BUILD.md §12).
 *
 * Scans recent Uniswap v4 `Initialize` events on Base mainnet (chain 8453 — where v4
 * hooks are busiest today, via launchpads like Flaunch), keeps the pools that run a
 * hook (hooks != address(0) — a reasonable proxy for "actively managed" rather than a
 * vanilla pool), and reads each one's current `slot0`/`liquidity` through the official
 * StateView contract.
 *
 * Honesty note: we don't have archive-RPC access, so this is a *current snapshot*
 * across recently-initialized hooked pools, not the 30-day hourly sweep BUILD.md
 * describes as the ideal. Depth is approximated the same way BUILD.md specifies —
 * assuming liquidity is roughly constant across the ±2% band, which undercounts pools
 * with concentrated ranges and overcounts pools with sparse, wide ranges. Treat the
 * output as directional evidence, not an audited figure.
 *
 * Usage: tsx launchpad-depth.ts [--blocks 400000] [--pools 8] [--band-bps 200]
 */

import { parseArgs } from "util";
import { createPublicClient, http, type Address, type Hex } from "viem";
import { base } from "viem/chains";

const { values } = parseArgs({
  options: {
    blocks: { type: "string", default: "400000" }, // ~9 days on Base (~2s blocks)
    pools: { type: "string", default: "8" },
    "band-bps": { type: "string", default: "200" }, // ±2%
    "rpc-url": { type: "string", default: "https://mainnet.base.org" },
  },
});

// Base mainnet (8453) — verified against developers.uniswap.org/docs/protocols/v4/deployments.
const POOL_MANAGER: Address = "0x498581fF718922c3f8e6A244956aF099B2652b2b" as Address;
const STATE_VIEW: Address = "0xA3c0c9b65baD0b08107Aa264b0f3dB444b867A71" as Address;

const INITIALIZE_EVENT = {
  type: "event",
  name: "Initialize",
  inputs: [
    { name: "id", type: "bytes32", indexed: true },
    { name: "currency0", type: "address", indexed: true },
    { name: "currency1", type: "address", indexed: true },
    { name: "fee", type: "uint24", indexed: false },
    { name: "tickSpacing", type: "int24", indexed: false },
    { name: "hooks", type: "address", indexed: false },
    { name: "sqrtPriceX96", type: "uint160", indexed: false },
    { name: "tick", type: "int24", indexed: false },
  ],
} as const;

const STATE_VIEW_ABI = [
  {
    type: "function",
    name: "getSlot0",
    stateMutability: "view",
    inputs: [{ name: "poolId", type: "bytes32" }],
    outputs: [
      { name: "sqrtPriceX96", type: "uint160" },
      { name: "tick", type: "int24" },
      { name: "protocolFee", type: "uint24" },
      { name: "lpFee", type: "uint24" },
    ],
  },
  {
    type: "function",
    name: "getLiquidity",
    stateMutability: "view",
    inputs: [{ name: "poolId", type: "bytes32" }],
    outputs: [{ name: "liquidity", type: "uint128" }],
  },
] as const;

type Pool = {
  id: Hex;
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
  initBlock: bigint;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      if (attempt > 6) throw err;
      const wait = Math.min(2000 * attempt, 10_000);
      console.log(`  (${label} hit a rate limit, retrying in ${wait}ms — attempt ${attempt})`);
      await sleep(wait);
    }
  }
}

async function main() {
  const blockWindow = BigInt(values.blocks as string);
  const maxPools = parseInt(values.pools as string, 10);
  const bandBps = parseInt(values["band-bps"] as string, 10);
  const rpcUrl = values["rpc-url"] as string;

  const client = createPublicClient({ chain: base, transport: http(rpcUrl) });

  const latest = await client.getBlockNumber();
  const fromBlock = latest > blockWindow ? latest - blockWindow : 0n;

  console.log(`Scanning Base mainnet PoolManager Initialize events, blocks ${fromBlock}-${latest}...`);

  // Public RPCs cap getLogs ranges (commonly ~10k-50k blocks), so page the request.
  const CHUNK = 10_000n;
  const pools: Pool[] = [];
  for (let start = fromBlock; start <= latest; start += CHUNK) {
    const end = start + CHUNK - 1n > latest ? latest : start + CHUNK - 1n;
    const logs = await withRetry(
      () => client.getLogs({ address: POOL_MANAGER, event: INITIALIZE_EVENT, fromBlock: start, toBlock: end }),
      `getLogs ${start}-${end}`
    );
    await sleep(250); // stay under the public RPC's rate limit
    for (const log of logs) {
      const { id, currency0, currency1 } = log.args as { id: Hex; currency0: Address; currency1: Address };
      // viem decodes non-indexed args into log.args alongside the indexed ones.
      const args = log.args as unknown as { fee: number; tickSpacing: number; hooks: Address };
      if (args.hooks && args.hooks.toLowerCase() !== "0x0000000000000000000000000000000000000000") {
        pools.push({
          id,
          currency0,
          currency1,
          fee: args.fee,
          tickSpacing: args.tickSpacing,
          hooks: args.hooks,
          initBlock: log.blockNumber ?? 0n,
        });
      }
    }
  }

  console.log(`Found ${pools.length} hooked pool(s) initialized in range. Sampling up to ${maxPools}.`);

  const sample = pools.slice(-maxPools); // most recently initialized
  const rows: {
    poolId: string;
    currency0: string;
    currency1: string;
    hooks: string;
    tick: number;
    liquidity: string;
    depthBelowRaw: string;
    depthAboveRaw: string;
  }[] = [];

  const bandFrac = bandBps / 10_000; // e.g. 0.02 for ±2%
  const sqrtLow = Math.sqrt(1 - bandFrac);
  const sqrtHigh = Math.sqrt(1 + bandFrac);

  for (const pool of sample) {
    const slot0 = await withRetry(
      () => client.readContract({ address: STATE_VIEW, abi: STATE_VIEW_ABI, functionName: "getSlot0", args: [pool.id] }),
      `getSlot0 ${pool.id}`
    );
    await sleep(250);
    const liquidity = await withRetry(
      () => client.readContract({ address: STATE_VIEW, abi: STATE_VIEW_ABI, functionName: "getLiquidity", args: [pool.id] }),
      `getLiquidity ${pool.id}`
    );
    await sleep(250);
    const [sqrtPriceX96, tick] = slot0 as [bigint, number, number, number];
    const L = liquidity as bigint;

    // BUILD.md §12.3: approximate in-band depth from active liquidity, assuming it's
    // roughly constant across the band (it isn't, in general — concentrated LPs break
    // this; flagged above).
    const Q96 = 2n ** 96n;
    const sqrtP = Number(sqrtPriceX96) / Number(Q96);
    const depthBelow = Number(L) * (sqrtP - sqrtP * sqrtLow); // token1 raw units
    const depthAbove = Number(L) * (sqrtP * sqrtHigh - sqrtP);

    rows.push({
      poolId: pool.id,
      currency0: pool.currency0,
      currency1: pool.currency1,
      hooks: pool.hooks,
      tick,
      liquidity: L.toString(),
      depthBelowRaw: depthBelow.toFixed(0),
      depthAboveRaw: depthAbove.toFixed(0),
    });
  }

  console.log("\nSample (current snapshot, raw token1-equivalent depth units — no price oracle applied):\n");
  console.table(rows);

  const zeroLiquidity = rows.filter((r) => r.liquidity === "0").length;
  console.log(
    `\n${zeroLiquidity}/${rows.length} sampled pools (${rows.length ? ((zeroLiquidity / rows.length) * 100).toFixed(0) : 0}%) ` +
      `had zero in-range liquidity at the sampled block — i.e. no depth at all near the current price.`
  );

  const fs = await import("fs");
  fs.mkdirSync("output", { recursive: true });
  fs.writeFileSync("output/snapshot.json", JSON.stringify({ fromBlock: fromBlock.toString(), toBlock: latest.toString(), bandBps, rows }, null, 2));
  console.log("\nWrote output/snapshot.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
