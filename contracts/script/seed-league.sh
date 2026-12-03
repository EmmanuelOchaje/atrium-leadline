#!/usr/bin/env bash
# Seeds the Proving Ground on a local anvil, after DeployLocal.s.sol:
#
#   bash script/seed-league.sh
#
# 1. SeedLeague.s.sol creates three more charters (Saltmarsh, Northline, Brightwater).
# 2. This script then plays out their delivery history with real anvil time jumps,
#    because vm.warp inside a broadcast script never moves the live chain's clock.
#
#   Saltmarsh   steers every epoch                      -> strong record
#   Northline   steers once, then goes dark and is poked -> mediocre record
#   Brightwater never steers, goes dark and is poked     -> poor record
#
# The jumps also move charter #1's clock forward about 8 minutes. The Console's
# autopilot reads chain time, so it picks up from there when you switch it on.
set -euo pipefail
cd "$(dirname "$0")/.."

RPC="${RPC_URL:-http://127.0.0.1:8545}"
# anvil's default account #0, the same deployer DeployLocal uses. Local only.
DEPLOYER_KEY="${PRIVATE_KEY:-0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80}"
# Fictional market makers' keys, as in SeedLeague.s.sol.
SALTMARSH_KEY=0x001111111111111111111111111111111111111111111111111111111111111a
NORTHLINE_KEY=0x002222222222222222222222222222222222222222222222222222222222222b
BRIGHTWATER_KEY=0x003333333333333333333333333333333333333333333333333333333333331c

out=$(forge script script/SeedLeague.s.sol --rpc-url "$RPC" --broadcast --slow -g 400 2>&1) || {
  echo "$out" | tail -20
  exit 1
}
id_of() { echo "$out" | sed -n "s/.*$1 charter id: *\([0-9]*\).*/\1/p" | head -1; }
SALTMARSH=$(id_of Saltmarsh)
NORTHLINE=$(id_of Northline)
BRIGHTWATER=$(id_of Brightwater)
HOOK=$(sed -n 's/.*"hook": *"\(0x[0-9a-fA-F]*\)".*/\1/p' script/addresses.local.json)
echo "Charters: Saltmarsh #$SALTMARSH, Northline #$NORTHLINE, Brightwater #$BRIGHTWATER (hook $HOOK)"

jump() {
  cast rpc --rpc-url "$RPC" evm_increaseTime "$1" >/dev/null
  cast rpc --rpc-url "$RPC" evm_mine >/dev/null
}
call() { # call <key> <signature> <args...>
  local key=$1 sig=$2
  shift 2
  cast send --rpc-url "$RPC" --private-key "$key" -- "$HOOK" "$sig" "$@" >/dev/null
}

# Epoch 0: Saltmarsh and Northline check in. Brightwater stays silent.
jump 100
call "$SALTMARSH_KEY" "steer(uint256,int24,int24)" "$SALTMARSH" -180 180
call "$NORTHLINE_KEY" "steer(uint256,int24,int24)" "$NORTHLINE" -180 180
# Brightwater's heartbeat is already past the 45s grace period.
call "$DEPLOYER_KEY" "poke(uint256)" "$BRIGHTWATER"
echo "Epoch 0: Saltmarsh and Northline steered, Brightwater poked"

# Epoch 1: Saltmarsh checks in again. Northline has gone dark and gets poked.
jump 100
call "$SALTMARSH_KEY" "steer(uint256,int24,int24)" "$SALTMARSH" -180 180
call "$DEPLOYER_KEY" "poke(uint256)" "$NORTHLINE"
echo "Epoch 1: Saltmarsh steered, Northline poked"

# Epochs 2-3: Saltmarsh keeps going; let enough time pass to close a few epochs.
for _ in 1 2; do
  jump 100
  call "$SALTMARSH_KEY" "steer(uint256,int24,int24)" "$SALTMARSH" -180 180
done
jump 130

for id in "$SALTMARSH" "$NORTHLINE" "$BRIGHTWATER"; do
  call "$DEPLOYER_KEY" "settle(uint256,uint256)" "$id" 32
done

closed=$(cast logs --rpc-url "$RPC" --from-block 0 --address "$HOOK" \
  "EpochClosed(uint256 indexed,uint32 indexed,address indexed,uint64,uint64,uint256,uint256,uint64,uint16,uint256,uint256)" 2>/dev/null |
  grep -c transactionHash || true)
echo "Seeded the Proving Ground: $closed closed epochs on chain."
