# Leadline demo runbook

How to run the live demo and record the video. Everything on camera happens in the
browser; the terminal only keeps the chain and the app running (and, optionally, shows
the test suite).

## 1. Set up (before recording)

Foundry installs to `~/.foundry/bin`. If `forge` isn't found, run
`export PATH="$HOME/.foundry/bin:$PATH"` in each terminal.

```bash
# Terminal 1: local chain, 1 s blocks. Keep it running for the whole demo.
anvil --block-time 1

# Terminal 2: deploy PoolManager, routers, tokens, the mined hook and charter #1,
# then give the Proving Ground some history.
cd contracts
forge script script/DeployLocal.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
bash script/seed-league.sh   # about a minute; closes 12 real epochs across 3 charters

# Terminal 3: the web app, at http://localhost:3000
pnpm -C packages/sdk build
pnpm web:dev
```

To reset between takes, stop anvil and repeat the three steps. Or save state once with
`anvil --block-time 1 --dump-state demo.json` and restart from it with
`anvil --block-time 1 --load-state demo.json`.

**Browser:** 1440 px wide, a clean profile, notifications off. Open these tabs in order:
`/`, `/charters/1`, `/charters/1/notices`, `/league`, `/charters/1/replay`, and the
verified hook on Blockscout (link in the README).

## 2. Keys

| Key | Does |
|---|---|
| **D** | Demo drawer (console page): swap flows, autopilot ("kill the bot"), fast-forward to epoch end |
| **S** | Stage mode: 120% zoom, header hidden, thicker Sounder lines. Press again or Esc to leave |
| **?** | Keyboard map |

The role switcher in the header (Issuer, Market maker, Understudy, Swapper, Anyone) uses
anvil's demo accounts, so there are no wallet pop-ups.

## 3. Script (about 5 minutes)

| Time | Screen | Say |
|---|---|---|
| 0:00 | Landing `/` | Issuers pay market makers for depth but can't verify any of it, and the market maker usually holds the inventory. Leadline is a Uniswap v4 hook that fixes that. Let the pool prove the depth. |
| 0:30 | `/charters/1`, press S | The issuer writes a charter: a ±2% band, target depth per side, uptime target, retainer escrowed up front. The hook owns the position, so the market maker can steer it but never take it. Every swap, the hook measures depth × time inside the band: Proof of Depth. |
| 1:10 | D, turn Autopilot on, then Calm (once) | Every swap updates the score on chain. No report to trust. Pay is the retainer times the share of target met. |
| 1:50 | `/charters/1/notices`: run 1, 3, 5, 6 | Withdraw the inventory: blocked, NotIssuer. Steer away from the price: blocked. Call the unlock callback directly, the Cork exploit: blocked. Wash-trade to pad the score: fees moved, depth didn't. |
| 2:40 | Back to the console. D, then Autopilot off. Wait about 45 s for the heartbeat to go stale (trim in editing). Role Anyone, then Poke. Role Issuer, then Hand over | The market maker goes dark. Anyone can move the position to a safe fallback range, and the issuer hands it to the Understudy in one transaction. |
| 3:30 | Point at the Log: the EpochClosed rows the handover wrote | The handover closed the epoch. The market maker is paid for the depth it delivered while it was alive; the stretch after it went dark pays nothing, and that share goes back to the issuer. |
| 3:55 | `/league`, then `/charters/1/replay` at ±1% | Every epoch becomes a public scorecard. Replay re-scores history with a stricter band: at ±1% this market maker would have earned nothing, because its depth wasn't that tight. |
| 4:20 | Terminal: `forge test` (cut to the summary). README evidence, Blockscout tab | 51 tests pass, including 128,000 random calls against each invariant. The two attacks a browser can't stage, an attacker-made pool and a market maker that reverts on receive, are covered by tests. Deployed and verified on Unichain Sepolia. On Base, 17 of 50 recently initialised hooked pools had no in-range liquidity at all. |
| 4:45 | Landing `/` | Others watch market makers. Leadline holds the keys. Don't trust your market maker's report. Let the pool prove the depth. |

For a 3-minute cut, drop 1:10–1:50 and 3:55–4:20.

## 4. What not to claim

- A coverage percentage: `forge coverage` doesn't run under `via_ir` (see README).
- Outreach or buyer quotes: none are in the repo.
- That the web page runs all 11 notices: it runs 9 live. Notices 10 and 11 point to
  their Foundry tests (`test_I2_SwapsInUnchartedPoolDoNotTouchCharterState` and
  `test_Recall_SucceedsEvenIfMarketMakerContractReverts`).
- The Base figure is a current snapshot, not a 30-day sweep.

## 5. Dry-run notes (3 Dec)

- Use Calm, once, in the live segment. Volatile, or Calm twice, moves the price far enough
  that the bot re-centres, and a re-centre can only redeploy the smaller side of the
  inventory (the market maker can never swap the issuer's tokens), so depth drops sharply.
  That's the design working, but it reads as a failing market maker on camera.
- Autopilot resets to Off on a page reload. Turn it back on after any refresh.
- Seed the league with `bash script/seed-league.sh` after DeployLocal, then build the SDK.
  DeployLocal rewrites `packages/sdk/src/addresses.ts`; the SDK must be built after it.
- Wait a second after each role switch before clicking the action.

## 6. If something breaks on stage

- Anvil misbehaves: restart from `--load-state demo.json` (under 20 s) and carry on.
- The browser fails: switch to the recorded video at the matching timestamp.
- A judge asks for proof: open the verified hook on Blockscout.
