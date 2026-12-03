import { useCallback, useEffect, useState } from "react";
import { usePublicClient, useWatchContractEvent } from "wagmi";
import { leadlineHookAbi } from "@leadline/sdk";
import { addresses, IS_LOCAL, type AppChainId } from "./chain";
import { getHookEvents } from "./logs";

export type CharterEvent = {
  blockNumber: bigint;
  logIndex: number;
  transactionHash: `0x${string}`;
  eventName: string;
  args: Record<string, unknown>;
};

/**
 * Historical + live log of a charter's lifecycle events, newest first.
 * Pulls from the deploy block once, then appends new blocks as they land.
 */
export function useCharterEvents(chainId: AppChainId, charterId: bigint, limit = 50) {
  const hook = addresses[chainId]?.hook as `0x${string}` | undefined;
  const deployBlock = BigInt(addresses[chainId]?.deployBlock ?? 0);
  const client = usePublicClient({ chainId });
  const [events, setEvents] = useState<CharterEvent[]>([]);

  useEffect(() => {
    if (!client || !hook) return;
    let cancelled = false;

    const load = () =>
      getHookEvents(client, hook, deployBlock)
        .then((logs) => {
          if (cancelled) return;
          // DepthUpdated fires on every swap (200 of them after the wash-trade notice)
          // and would bury the lifecycle events; the live watchers skip it too.
          const forThisCharter = logs.filter(
            (log) => (log.args as { id?: bigint }).id === charterId && log.eventName !== "DepthUpdated"
          );
          setEvents(toCharterEvents(forThisCharter).slice(-limit).reverse());
        })
        .catch(() => {
          // Chain not reachable yet; the live watcher (local) or the next poll (testnet) picks it up.
        });

    load();
    // Public testnet RPCs don't keep log filters, so re-read every 30s instead of watching.
    const timer = IS_LOCAL ? undefined : setInterval(load, 30_000);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [client, hook, deployBlock, charterId, limit]);

  // Stable on purpose: wagmi re-creates the log filter whenever onLogs changes.
  // As a fresh function per render (every 3s charter refetch), the filter was
  // torn down before its first 4s poll, so live events never reached the log.
  const onLogs = useCallback(
    (logs: readonly any[]) => {
      const forThisCharter = logs.filter((log) => (log.args as { id?: bigint }).id === charterId);
      if (forThisCharter.length === 0) return;
      setEvents((prev) => [...toCharterEvents(forThisCharter).reverse(), ...prev].slice(0, limit));
    },
    [charterId, limit]
  );

  useWatchContractEvent({ address: hook, abi: leadlineHookAbi, eventName: "Steered", enabled: IS_LOCAL && Boolean(hook), onLogs });
  useWatchContractEvent({ address: hook, abi: leadlineHookAbi, eventName: "Pinged", enabled: IS_LOCAL && Boolean(hook), onLogs });
  useWatchContractEvent({ address: hook, abi: leadlineHookAbi, eventName: "Poked", enabled: IS_LOCAL && Boolean(hook), onLogs });
  useWatchContractEvent({
    address: hook,
    abi: leadlineHookAbi,
    eventName: "HandedOver",
    enabled: IS_LOCAL && Boolean(hook),
    onLogs,
  });
  useWatchContractEvent({
    address: hook,
    abi: leadlineHookAbi,
    eventName: "EpochClosed",
    enabled: IS_LOCAL && Boolean(hook),
    onLogs,
  });
  useWatchContractEvent({ address: hook, abi: leadlineHookAbi, eventName: "Recalled", enabled: IS_LOCAL && Boolean(hook), onLogs });

  return events;
}

function toCharterEvents(logs: readonly any[]): CharterEvent[] {
  return logs.map((log) => ({
    blockNumber: log.blockNumber,
    logIndex: log.logIndex,
    transactionHash: log.transactionHash,
    eventName: log.eventName,
    args: log.args,
  }));
}
