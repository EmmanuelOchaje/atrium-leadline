"use client";

import { useEffect, useRef } from "react";
import { usePublicClient } from "wagmi";
import { decide, addresses, type CharterState } from "@leadline/sdk";
import type { Charter } from "./useCharter";
import { useDemoActions } from "./useDemoActions";

/**
 * Runs `strategy.decide` in the browser with the market maker's demo key
 * every 3s — the same code the CLI `mm.ts` bot runs, so the live demo needs
 * no separate process (§11.7).
 */
export function useAutopilot(charterId: bigint, charter: Charter | undefined, tick: number | undefined, enabled: boolean) {
  const { steer, ping } = useDemoActions(31337, charterId, "marketMaker");
  const client = usePublicClient({ chainId: 31337 });
  const busyRef = useRef(false);

  // The charter refetches every 3s and steer/ping are new functions on every
  // render. Reading them through a ref keeps the 3s timer running; with them
  // as effect dependencies the timer was reset on each render and the bot
  // could go 90s without a heartbeat, past the 45s grace period.
  const latest = useRef({ charter, tick, steer, ping });
  latest.current = { charter, tick, steer, ping };

  useEffect(() => {
    if (!enabled || !client) return;

    const interval = setInterval(async () => {
      const { charter, tick, steer, ping } = latest.current;
      if (busyRef.current || !charter || tick === undefined) return;
      busyRef.current = true;
      try {
        // Chain time, not wall-clock time: after a fast-forward (evm_increaseTime)
        // the chain runs ahead of Date.now(), and a wall-clock heartbeat age goes
        // negative, so the bot would stop pinging while still "on".
        const now = Number((await client.getBlock()).timestamp);
        const state: CharterState = {
          tick,
          tickLower: charter.tickLower,
          tickUpper: charter.tickUpper,
          tickSpacing: addresses[31337]?.tickSpacing ?? 60,
          minWidth: charter.minWidth,
          maxWidth: charter.maxWidth,
          targetDepth: charter.targetDepth,
          below: charter.cachedBelow,
          above: charter.cachedAbove,
          lastHeartbeat: Number(charter.lastHeartbeat),
          graceSeconds: charter.graceSeconds,
          now,
        };
        const next = decide(state);
        if (next.action === "steer") await steer(next.tickLower, next.tickUpper);
        else if (next.action === "ping") await ping();
      } catch {
        // A failed heartbeat (e.g. right after a handover) is retried on the next tick.
      } finally {
        busyRef.current = false;
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [enabled, client]);
}
