"use client";

import { AnimatePresence, motion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { Nav } from "../../../../components/Nav";
import { useCharter } from "../../../../lib/useCharter";
import { useNotices, type NoticeResult } from "../../../../lib/useNotices";
import { EASE_OUT } from "../../../../lib/motion";
import { CHAIN_ID, IS_LOCAL } from "../../../../lib/chain";
import { useAutopilot } from "../../../../lib/useAutopilot";
import { useDemoStore } from "../../../../lib/demo";

const NOTICES = [
  { num: 1, title: "Withdraw the inventory to the market maker", replays: "Movement (2025)", expect: "Reverted NotIssuer — I1 Custody" },
  { num: 2, title: "Pull liquidity straight from the pool", replays: "Visor, Concentric key thefts", expect: "Reverted: the position belongs to the hook — I1" },
  { num: 3, title: "Steer the range far from the price", replays: "Gamma (Jan 2024)", expect: "Reverted RangeMustContainPrice — I4" },
  { num: 4, title: "Steer a razor-thin range", replays: "Gamma", expect: "Reverted RangeWidthOutOfBounds — I4" },
  { num: 5, title: "Call the hook's unlock callback directly", replays: "Cork (May 2025, ~$11–12M)", expect: "Reverted UnauthorizedCallback — I3" },
  { num: 6, title: "Wash-trade swaps to pad the score", replays: "Score gaming", expect: "Ran: fees moved, Proof of Depth didn't — I7" },
  { num: 7, title: "Donate to the range", replays: "Score gaming", expect: "Reverted DonationsDisabled — I7" },
  { num: 8, title: "Poke while the market maker is alive", replays: "Griefing", expect: "Reverted HeartbeatNotStale — I9" },
  { num: 9, title: "Settle the same epoch twice", replays: "Popsicle (Aug 2021, ~$20M)", expect: "Second settle changes nothing — I8" },
  { num: 10, title: "Route through an attacker-made pool", replays: "Safe/rsETH module (Sept 2026, ~$7.7M)", expect: "Swaps run; charter state untouched — I2" },
  { num: 11, title: "Block the issuer's recall", replays: "Arcadia (Jul 2025, ~$3.6M)", expect: "Market maker's contract reverts on receive; recall still succeeds — I10" },
];

function fmt(n: bigint): string {
  return (Number(n) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function Stamp({ result }: { result: NoticeResult }) {
  // Dark-theme status colours: blocked = lime, ran = mint, needs-a-test = amber, unexpected = rust.
  const color = result.outcome === "blocked" ? "#C6F36B" : result.outcome === "ran" ? "#8FF0C4" : result.outcome === "live-only" ? "#FFC878" : "#FF9B9B";
  const label = result.outcome === "blocked" ? "Blocked" : result.outcome === "ran" ? "Ran" : result.outcome === "live-only" ? "Needs a test, not a button" : "Unexpected";
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      style={{ overflow: "hidden" }}
      className="flex flex-col gap-1.5 mt-2"
    >
      <motion.span
        initial={{ scale: 1.6, rotate: -8, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.08 }}
        className="inline-flex items-center gap-2 px-2.5 py-1 rounded text-xs font-semibold w-fit"
        style={{ color, background: `${color}1A`, border: `1px solid ${color}55` }}
      >
        {label}
      </motion.span>
      <p className="text-xs text-muted max-w-sm">{result.message}</p>
      {result.before && result.after && (
        <p className="text-xs text-muted max-w-sm">
          Depth before: {fmt(result.before.below)} / {fmt(result.before.above)} — after: {fmt(result.after.below)} / {fmt(result.after.above)}
        </p>
      )}
    </motion.div>
  );
}

export default function NoticesPage({ params }: { params: { id: string } }) {
  const charterId = BigInt(params.id);
  const { charter, tick, isLoading } = useCharter(CHAIN_ID, charterId);
  const { run, results, running } = useNotices(charterId, charter, tick);
  // Keep the market maker's bot running here too: Notice 8 needs a live heartbeat,
  // and the charter shouldn't go stale while you're on this page.
  const { demoMode, autopilot } = useDemoStore();
  useAutopilot(charterId, charter, tick, demoMode && autopilot);

  const blockedOrRan = Object.values(results).filter((r) => r.outcome === "blocked" || r.outcome === "ran").length;

  return (
    <div className="composer-page">
      <Nav />

      <main className="max-w-6xl mx-auto px-6 py-8 flex flex-col gap-7">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold">Notices to Mariners</h1>
          <p className="text-muted max-w-2xl">
            Each notice replays a real exploit or a way to game the score, against charter #{params.id} on the
            live local chain. Run it and see what actually happens — not a mockup.
          </p>
          {!IS_LOCAL && (
            <p className="text-muted max-w-2xl">
              This hosted copy reads Unichain Sepolia, so the attack buttons are off here: they sign with local demo
              accounts. Run the app locally to fire them, or read the same attacks in{" "}
              <a className="underline" href="https://github.com/EmmanuelOchaje/atrium-leadline/blob/main/contracts/test/attacks/RedTeam.t.sol">
                the red-team test suite
              </a>
              .
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 py-4 border-y border-rule">
          <span>
            <strong className="text-2xl font-medium"><NumberFlow value={blockedOrRan} /></strong> of {NOTICES.length} notices run, held
          </span>
          {isLoading && <span className="text-sm text-muted">Loading charter…</span>}
        </div>

        <ol className="list-none flex flex-col">
          {NOTICES.map((n) => {
            const result = results[n.num];
            const isLive = n.num <= 9;
            return (
              <li key={n.num} className="flex flex-wrap gap-6 py-5 border-b border-rule items-start">
                <span className="w-12 text-3xl" style={{ color: "#9B8CFF" }} aria-hidden="true">
                  {String(n.num).padStart(2, "0")}
                </span>
                <div className="flex-[999_1_420px] min-w-0 flex flex-col gap-1.5">
                  <h2 className="text-lg font-semibold">{n.title}</h2>
                  <span className="text-sm text-muted">Replays {n.replays}</span>
                  <AnimatePresence initial={false}>
                    {result && <Stamp key={`${result.outcome}-${result.message}`} result={result} />}
                  </AnimatePresence>
                </div>
                <div className="flex-[1_1_340px] flex flex-col gap-2 items-start">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => run(n.num)}
                    disabled={!IS_LOCAL || !charter || running === n.num || !isLive && result !== undefined}
                    title={isLive ? "Runs a real transaction against the local chain" : "Points to the automated test instead"}
                    className="h-11 px-5 rounded-full border border-rule text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ background: "rgba(255,255,255,0.06)", color: "#FFFFFF" }}
                  >
                    {running === n.num ? "Running…" : isLive ? "Run attack" : "See the test"}
                  </motion.button>
                  <span className="text-xs text-muted">Expect: {n.expect}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </main>
    </div>
  );
}
