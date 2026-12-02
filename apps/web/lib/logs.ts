import type { ContractEventName, PublicClient } from "viem";
import { leadlineHookAbi } from "@leadline/sdk";

// Public testnet RPCs cap eth_getLogs ranges; anvil doesn't. Split long ranges
// into fixed windows and fetch a few at a time.
const WINDOW = 10_000n;
const CONCURRENCY = 4;

type EventName = ContractEventName<typeof leadlineHookAbi>;

export async function getHookEvents<N extends EventName | undefined = undefined>(
  client: PublicClient,
  hook: `0x${string}`,
  fromBlock: bigint,
  eventName?: N
) {
  const latest = await client.getBlockNumber();
  const windows: [bigint, bigint][] = [];
  for (let start = fromBlock; start <= latest; start += WINDOW) {
    const end = start + WINDOW - 1n < latest ? start + WINDOW - 1n : latest;
    windows.push([start, end]);
  }

  const results: Awaited<ReturnType<typeof fetchWindow<N>>>[] = [];
  for (let i = 0; i < windows.length; i += CONCURRENCY) {
    const batch = windows.slice(i, i + CONCURRENCY);
    results.push(...(await Promise.all(batch.map(([from, to]) => fetchWindow(client, hook, from, to, eventName)))));
  }
  return results.flat();
}

function fetchWindow<N extends EventName | undefined>(
  client: PublicClient,
  hook: `0x${string}`,
  fromBlock: bigint,
  toBlock: bigint,
  eventName?: N
) {
  return client.getContractEvents({ address: hook, abi: leadlineHookAbi, eventName, fromBlock, toBlock });
}
