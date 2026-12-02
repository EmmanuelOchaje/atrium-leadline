import { parseEventLogs, type ContractEventName, type Hex, type Log, type PublicClient } from "viem";
import { leadlineHookAbi } from "@leadline/sdk";
import { EXPLORER_URL, IS_LOCAL } from "./chain";

type EventName = ContractEventName<typeof leadlineHookAbi>;

/**
 * Every hook event since `fromBlock`, optionally one event type only.
 * Local chain: one eth_getLogs call. Testnet: the public RPC refuses long
 * eth_getLogs ranges, so read the explorer's indexed logs instead and fall
 * back to windowed eth_getLogs if the explorer is unreachable.
 */
export async function getHookEvents<N extends EventName | undefined = undefined>(
  client: PublicClient,
  hook: `0x${string}`,
  fromBlock: bigint,
  eventName?: N
) {
  if (IS_LOCAL) return fetchRange(client, hook, fromBlock, "latest", eventName);
  try {
    return await fromExplorer(hook, fromBlock, eventName);
  } catch {
    return fromRpcWindows(client, hook, fromBlock, eventName);
  }
}

function fetchRange<N extends EventName | undefined>(
  client: PublicClient,
  hook: `0x${string}`,
  fromBlock: bigint,
  toBlock: bigint | "latest",
  eventName?: N
) {
  return client.getContractEvents({ address: hook, abi: leadlineHookAbi, eventName, fromBlock, toBlock });
}

type Results<N extends EventName | undefined> = Awaited<ReturnType<typeof fetchRange<N>>>;

type ExplorerLog = {
  address: { hash: string } | string;
  block_hash: Hex;
  block_number: number;
  data: Hex;
  index: number;
  topics: (Hex | null)[];
  transaction_hash: Hex;
};

async function fromExplorer<N extends EventName | undefined>(hook: `0x${string}`, fromBlock: bigint, eventName?: N) {
  const raw: Log[] = [];
  let params = "";
  for (let page = 0; page < 50; page++) {
    const res = await fetch(`${EXPLORER_URL}/api/v2/addresses/${hook}/logs${params}`);
    if (!res.ok) throw new Error(`explorer ${res.status}`);
    const body = (await res.json()) as { items: ExplorerLog[]; next_page_params: Record<string, string | number> | null };
    for (const item of body.items) {
      const addr = typeof item.address === "string" ? item.address : item.address.hash;
      if (addr.toLowerCase() !== hook.toLowerCase() || BigInt(item.block_number) < fromBlock) continue;
      raw.push({
        address: addr as `0x${string}`,
        blockHash: item.block_hash,
        blockNumber: BigInt(item.block_number),
        data: item.data,
        logIndex: item.index,
        topics: item.topics.filter((t): t is Hex => t !== null) as [Hex, ...Hex[]],
        transactionHash: item.transaction_hash,
        transactionIndex: 0,
        removed: false,
      });
    }
    if (!body.next_page_params) break;
    params = "?" + new URLSearchParams(Object.entries(body.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  // The explorer lists newest first; callers expect chain order.
  raw.sort((a, b) => (a.blockNumber! === b.blockNumber! ? a.logIndex! - b.logIndex! : a.blockNumber! < b.blockNumber! ? -1 : 1));
  const parsed = parseEventLogs({ abi: leadlineHookAbi, logs: raw, eventName: eventName as EventName | undefined });
  return parsed as unknown as Results<N>;
}

// Fallback for when the explorer is down: small windows, two at a time.
const WINDOW = 2_000n;
const CONCURRENCY = 2;

async function fromRpcWindows<N extends EventName | undefined>(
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
  const results: Results<N>[] = [];
  for (let i = 0; i < windows.length; i += CONCURRENCY) {
    const batch = windows.slice(i, i + CONCURRENCY);
    results.push(...(await Promise.all(batch.map(([from, to]) => fetchRange(client, hook, from, to, eventName)))));
  }
  return results.flat() as Results<N>;
}
