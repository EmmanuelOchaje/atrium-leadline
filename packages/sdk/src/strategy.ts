/**
 * Default market-maker strategy, shared by the CLI bot and the web autopilot.
 * Deliberately simple: Leadline's innovation is the hook, not the bot.
 */
import { alignDown, alignUp } from "./ticks";

export type CharterState = {
  tick: number;
  tickLower: number;
  tickUpper: number;
  tickSpacing: number;
  minWidth: number;
  maxWidth: number;
  targetDepth: bigint;
  below: bigint;
  above: bigint;
  lastHeartbeat: number; // unix seconds
  graceSeconds: number;
  now: number; // unix seconds
};

export type StrategyAction =
  | { action: "steer"; tickLower: number; tickUpper: number }
  | { action: "ping" }
  | { action: "wait" };

/**
 * Re-centre when the price has left the middle 50% of the range. Otherwise
 * ping once heartbeat age passes 60% of the grace period, so a healthy
 * charter never goes stale.
 *
 * Low depth alone is not a reason to steer: re-centring can't add inventory,
 * and after the price moves the inventory is lopsided, so each re-centre
 * redeploys only the smaller side. Steering on every tick while depth sat
 * under target (which it does whenever the deposit is close to the target)
 * ratcheted the position's liquidity down to nothing.
 */
export function decide(state: CharterState): StrategyAction {
  const { tick, tickLower, tickUpper, tickSpacing, minWidth, maxWidth, lastHeartbeat, graceSeconds, now } = state;

  const width = tickUpper - tickLower;
  const quarter = width / 4;
  const inMiddleHalf = tick >= tickLower + quarter && tick <= tickUpper - quarter;

  if (!inMiddleHalf) {
    const clampedWidth = Math.min(maxWidth, Math.max(minWidth, width));
    const half = clampedWidth / 2;
    const newLower = alignDown(tick - half, tickSpacing);
    const newUpper = alignUp(tick + half, tickSpacing);
    if (newLower !== tickLower || newUpper !== tickUpper) {
      return { action: "steer", tickLower: newLower, tickUpper: newUpper };
    }
  }

  const heartbeatAge = now - lastHeartbeat;
  if (heartbeatAge > graceSeconds * 0.6) {
    return { action: "ping" };
  }

  return { action: "wait" };
}
