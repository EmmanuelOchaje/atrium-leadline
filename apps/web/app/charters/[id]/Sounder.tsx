"use client";

import { motion } from "framer-motion";
import { LEAD_SPRING } from "../../../lib/motion";

const W = 900;
const H = 380;
const AXIS_L = 40;
const AXIS_R = 860;
const TOP = 70;
const BOTTOM = 280;

/** tick -> price ratio, relative to an arbitrary tick0 (we only need relative spacing here). */
function tickToRel(tick: number, tick0: number): number {
  return Math.pow(1.0001, tick - tick0);
}

/**
 * The Sounder: a cross-section of the charter's position, its depth band and
 * the live price, drawn as a "water" chart. All x-positions are derived from
 * real ticks (tickLower/tickUpper/bandTicks/currentTick) so the chart moves
 * with the chain, not a canned animation.
 */
export function Sounder({
  tick,
  tickLower,
  tickUpper,
  bandTicks,
  below,
  above,
  target,
  priceText,
}: {
  tick: number | undefined;
  tickLower: number;
  tickUpper: number;
  bandTicks: number;
  below: bigint;
  above: bigint;
  target: bigint;
  /** Overrides the price caption, e.g. in the composer preview where there is no live price yet. */
  priceText?: string;
}) {
  if (tick === undefined) {
    return (
      <div style={{ aspectRatio: "900/380", display: "grid", placeItems: "center", color: "#9AAAB8" }}>
        Waiting for price…
      </div>
    );
  }

  const bandLo = tick - bandTicks;
  const bandHi = tick + bandTicks;
  // The view centres on the current price (BUILD.md §11.4), wide enough to show the band
  // with room either side. A wide position range (e.g. after a poke to fallback) is clipped
  // to the view instead of stretching the axis until the band is a few pixels wide.
  const half = Math.max(bandTicks * 3, 600);
  const lo = tick - half;
  const hi = tick + half;
  const span = hi - lo;
  const x = (t: number) => AXIS_L + ((Math.min(Math.max(t, lo), hi) - lo) / span) * (AXIS_R - AXIS_L);

  const xp = x(tick);
  const bandL = x(bandLo);
  const bandR = x(bandHi);
  // Range edges inside the view; the fills only cover where the position actually is.
  const rangeL = x(tickLower);
  const rangeR = x(tickUpper);
  const lowerOff = tickLower < lo;
  const upperOff = tickUpper > hi;
  const inBand = tick >= tickLower - bandTicks && tick <= tickUpper + bandTicks;

  const belowPct = target > 0n ? Math.min(Number(below) / Number(target), 1) : 0;
  const abovePct = target > 0n ? Math.min(Number(above) / Number(target), 1) : 0;

  const priceLabel = tickToRel(tick, tickLower).toFixed(4);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Depth either side of the current price" style={{ width: "100%", height: "auto", display: "block", borderRadius: 20 }}>
      <defs>
        <linearGradient id="ll-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#16245A" />
          <stop offset="0.6" stopColor="#0E2C45" />
          <stop offset="1" stopColor="#0A1A2A" />
        </linearGradient>
        <linearGradient id="ll-below" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#CEFFEA" stopOpacity={0.8} />
          <stop offset="1" stopColor="#2EAA8C" stopOpacity={0.18} />
        </linearGradient>
        <linearGradient id="ll-above" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#DED6FF" stopOpacity={0.8} />
          <stop offset="1" stopColor="#6E5ADC" stopOpacity={0.18} />
        </linearGradient>
      </defs>

      <rect x={0} y={0} width={W} height={H} fill="url(#ll-water)" />

      {/* depth fill, scaled to how close each side is to target. Both sides
          spring to each new reading and rise from the seabed on first load. */}
      <motion.rect
        initial={{ attrX: Math.min(rangeL, xp), attrY: BOTTOM, height: 0, width: Math.max(xp - rangeL, 0) }}
        animate={{ attrX: Math.min(rangeL, xp), attrY: BOTTOM - (BOTTOM - TOP) * belowPct, height: (BOTTOM - TOP) * belowPct, width: Math.max(xp - rangeL, 0) }}
        transition={LEAD_SPRING}
        fill="url(#ll-below)"
      />
      <motion.rect
        initial={{ attrX: xp, attrY: BOTTOM, height: 0, width: Math.max(rangeR - xp, 0) }}
        animate={{ attrX: xp, attrY: BOTTOM - (BOTTOM - TOP) * abovePct, height: (BOTTOM - TOP) * abovePct, width: Math.max(rangeR - xp, 0) }}
        transition={LEAD_SPRING}
        fill="url(#ll-above)"
      />

      <line x1={AXIS_L} y1={BOTTOM} x2={AXIS_R} y2={BOTTOM} stroke="#FFFFFF" strokeWidth={1.5} strokeOpacity={0.85} />
      <line x1={AXIS_L} y1={TOP} x2={AXIS_R} y2={TOP} stroke="#CEFFEA" strokeWidth={1.25} strokeOpacity={0.8} />

      {/* band boundaries: they follow the price, so they glide with it. Attributes are
          animated directly (not a <g> transform) so positions never depend on a measure pass. */}
      {[{ x: bandL, label: "band lo" }, { x: bandR, label: "band hi" }].map((b) => (
        <g key={b.label}>
          <motion.line
            initial={false}
            animate={{ x1: b.x, x2: b.x }}
            transition={LEAD_SPRING}
            y1={52}
            y2={308}
            stroke="#FFFFFF"
            strokeWidth={1.25}
            strokeDasharray="6 6"
            strokeOpacity={0.85}
          />
          <motion.text
            initial={false}
            animate={{ attrX: b.x }}
            transition={LEAD_SPRING}
            y={46}
            fill="#FFFFFF"
            fontSize={13}
            fontFamily="Inter, sans-serif"
            textAnchor="middle"
          >
            {b.label}
          </motion.text>
        </g>
      ))}

      {/* position range: moves when the market maker steers or a poke widens it */}
      <motion.text initial={false} animate={{ attrX: rangeL }} transition={LEAD_SPRING} y={90} fill="#CEFFEA" fontSize={12} fontFamily="Inter, sans-serif">
        {lowerOff ? "← range lo" : "range lo"}
      </motion.text>
      <motion.text initial={false} animate={{ attrX: rangeR }} transition={LEAD_SPRING} y={90} fill="#DED6FF" fontSize={12} fontFamily="Inter, sans-serif" textAnchor="end">
        {upperOff ? "range hi →" : "range hi"}
      </motion.text>

      {/* current price: the lead line. The one orchestrated moment (§11.2):
          on every DepthUpdated it springs to the new price. */}
      <motion.circle
        initial={false}
        animate={{ cx: xp }}
        transition={LEAD_SPRING}
        cy={BOTTOM + 4}
        r={70}
        fill="none"
        stroke={inBand ? "#C6F36B" : "#FF9B9B"}
        className="ll-ping"
        strokeWidth={1.5}
      />
      <motion.line
        initial={false}
        animate={{ x1: xp, x2: xp }}
        transition={LEAD_SPRING}
        y1={44}
        y2={BOTTOM}
        stroke={inBand ? "#C6F36B" : "#FF9B9B"}
        strokeWidth={2}
        style={{ filter: `drop-shadow(0 0 6px ${inBand ? "rgba(198,243,107,1)" : "rgba(255,155,155,1)"})`, transition: "stroke 0.3s" }}
      />
      <motion.text
        initial={false}
        animate={{ attrX: xp }}
        transition={LEAD_SPRING}
        y={352}
        fill="#FFFFFF"
        fontSize={14}
        fontWeight={600}
        fontFamily="Inter, sans-serif"
        textAnchor="middle"
      >
        {priceText ?? `Price ≈ ${priceLabel}`}
      </motion.text>
    </svg>
  );
}
