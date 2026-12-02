// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {DepthMath} from "../../src/libraries/DepthMath.sol";

/// @notice Exports DepthMath results for 1,000 pseudo-random cases so the TypeScript
///         mirror (packages/sdk/src/depth.ts) can be checked against Solidity (BUILD.md §5.4 #7).
///         Deterministic: same seed, same file, so re-running never churns git.
///         JSON Lines (one case per line) so memory stays flat across 1,000 cases.
contract DepthVectorsTest is Test {
    uint256 internal constant N = 1000;
    string internal constant OUT = "../packages/sdk/test/depth.vectors.jsonl";

    function _rand(uint256 i, uint256 salt) internal pure returns (uint256) {
        return uint256(keccak256(abi.encode(i, salt)));
    }

    function test_ExportVectors() public {
        vm.writeFile(OUT, "");
        for (uint256 i = 0; i < N; i++) {
            // Current tick within ±350,000 (prices 1e-15 .. 1e15): covers every realistic pool,
            // including TIDE/USDC (18 vs 6 decimals, raw price ~1e-13, tick ~ -299,000).
            // Far beyond that, valuing depth in quote units can exceed 256 bits.
            int24 tick = int24(int256(_rand(i, 1) % 700_001) - 350_000);
            // Price strictly inside [sqrtAt(tick), sqrtAt(tick + 1)) so non-exact prices are covered.
            uint160 lo = TickMath.getSqrtPriceAtTick(tick);
            uint160 hi = TickMath.getSqrtPriceAtTick(tick + 1);
            uint160 sqrtP = lo + uint160(_rand(i, 2) % (hi - lo));
            int24 bandTicks = int24(int256(10 + _rand(i, 3) % 1991));
            // Ranges usually straddle the price; 1 in 5 sits wholly to one side.
            int24 tickLower = tick - int24(int256(_rand(i, 4) % 5000));
            int24 tickUpper = tick + 1 + int24(int256(_rand(i, 5) % 5000));
            uint256 side = _rand(i, 6) % 10;
            if (side == 0) {
                tickLower = tick + 1 + int24(int256(_rand(i, 7) % 3000));
                tickUpper = tickLower + 1 + int24(int256(_rand(i, 8) % 3000));
            } else if (side == 1) {
                tickUpper = tick - int24(int256(_rand(i, 7) % 3000));
                tickLower = tickUpper - 1 - int24(int256(_rand(i, 8) % 3000));
            }
            uint128 liquidity = uint128(_rand(i, 9) % (uint256(1) << 96)) + 1;
            bool quoteIsCurrency1 = _rand(i, 10) % 2 == 0;

            (uint256 below, uint256 above) =
                DepthMath.depthInBand(sqrtP, tick, tickLower, tickUpper, liquidity, bandTicks, quoteIsCurrency1);

            // Big integers as strings: they don't fit a JS number.
            string memory line = string.concat(
                '{"sqrtPriceX96":"',
                vm.toString(sqrtP),
                '","tick":',
                vm.toString(tick),
                ',"tickLower":',
                vm.toString(tickLower),
                ',"tickUpper":',
                vm.toString(tickUpper),
                ',"liquidity":"',
                vm.toString(liquidity),
                '","bandTicks":',
                vm.toString(bandTicks),
                ',"quoteIsCurrency1":',
                quoteIsCurrency1 ? "true" : "false",
                ',"below":"',
                vm.toString(below),
                '","above":"',
                vm.toString(above),
                '"}'
            );
            vm.writeLine(OUT, line);
        }
    }
}
