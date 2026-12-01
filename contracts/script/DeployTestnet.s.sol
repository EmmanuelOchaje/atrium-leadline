// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {PoolDonateTest} from "@uniswap/v4-core/src/test/PoolDonateTest.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {HookMiner} from "@uniswap/v4-periphery/test/shared/HookMiner.sol";

import {LeadlineHook} from "../src/LeadlineHook.sol";
import {ILeadline} from "../src/interfaces/ILeadline.sol";
import {MockERC20} from "../test/utils/MockERC20.sol";

/// @notice Unichain Sepolia deployment. Mirrors DeployLocal.s.sol but reuses the chain's own
/// PoolManager (never deployed by us — the whole point of a testnet run is proving this
/// against Uniswap's real infrastructure) instead of deploying a fresh one, and funds fresh
/// throwaway demo accounts from the deployer instead of anvil's famous dev keys, which would
/// be a bad idea to rely on on a real (if valueless) public network.
///
/// PoolManager/PositionManager/StateView addresses below are Unichain Sepolia (chain 1301)
/// from https://developers.uniswap.org/docs/protocols/v4/deployments — verified against that
/// page directly, not from memory, per BUILD.md §8. Re-verify before relying on this script
/// if deploying to a different testnet or after Uniswap redeploys.
contract DeployTestnet is Script {
    using PoolIdLibrary for PoolKey;

    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant UNICHAIN_SEPOLIA_POOL_MANAGER = 0x00B036B58a818B1BC34d502D3fE730Db729e62AC;
    uint160 constant SQRT_PRICE_1_1 = 79228162514264337593543950336;
    int24 constant TICK_SPACING = 60;

    function run() external {
        uint256 deployerKey = vm.envUint("TESTNET_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        address issuer = deployer;

        address marketMaker = vm.addr(vm.envUint("MM_PRIVATE_KEY"));
        address understudy = vm.addr(vm.envUint("UNDERSTUDY_PRIVATE_KEY"));
        address swapper = vm.addr(vm.envUint("SWAPPER_PRIVATE_KEY"));

        IPoolManager poolManager = IPoolManager(UNICHAIN_SEPOLIA_POOL_MANAGER);

        vm.startBroadcast(deployerKey);

        PoolSwapTest swapRouter = new PoolSwapTest(poolManager);
        PoolModifyLiquidityTest modifyLiquidityRouter = new PoolModifyLiquidityTest(poolManager);
        PoolDonateTest donateRouter = new PoolDonateTest(poolManager);

        // Gas on Unichain Sepolia is a fraction of a gwei, so a steer/ping/swap costs
        // negligible ETH — size these for the deployer's actual faucet balance, not L1 habits.
        _fundWithEth(marketMaker, 0.0001 ether);
        _fundWithEth(understudy, 0.0001 ether);
        _fundWithEth(swapper, 0.0001 ether);

        MockERC20 tide = new MockERC20("Tide", "TIDE", 18);
        MockERC20 usdc = new MockERC20("USDC", "USDC", 6);
        (MockERC20 token0, MockERC20 token1) = address(tide) < address(usdc) ? (tide, usdc) : (usdc, tide);

        uint160 flags = uint160(Hooks.AFTER_SWAP_FLAG | Hooks.BEFORE_DONATE_FLAG);
        bytes memory constructorArgs = abi.encode(poolManager);
        (address hookAddress, bytes32 salt) =
            HookMiner.find(CREATE2_DEPLOYER, flags, type(LeadlineHook).creationCode, constructorArgs);
        LeadlineHook hook = new LeadlineHook{salt: salt}(poolManager);
        require(address(hook) == hookAddress, "DeployTestnet: hook address mismatch");

        PoolKey memory poolKey = PoolKey({
            currency0: Currency.wrap(address(token0)),
            currency1: Currency.wrap(address(token1)),
            fee: 3000,
            tickSpacing: TICK_SPACING,
            hooks: hook
        });
        poolManager.initialize(poolKey, SQRT_PRICE_1_1);

        token0.mint(deployer, 1_000_000e18);
        token1.mint(deployer, 1_000_000e18);
        token0.approve(address(modifyLiquidityRouter), type(uint256).max);
        token1.approve(address(modifyLiquidityRouter), type(uint256).max);
        modifyLiquidityRouter.modifyLiquidity(
            poolKey,
            ModifyLiquidityParams({tickLower: -6000, tickUpper: 6000, liquidityDelta: 50_000e18, salt: bytes32(0)}),
            ""
        );

        token0.mint(swapper, 100_000e18);
        token1.mint(swapper, 100_000e18);
        token0.mint(issuer, 1_000_000e18);
        token1.mint(issuer, 1_000_000e18);

        token0.approve(address(hook), type(uint256).max);
        token1.approve(address(hook), type(uint256).max);

        vm.stopBroadcast();
        vm.startBroadcast(vm.envUint("SWAPPER_PRIVATE_KEY"));
        token0.approve(address(swapRouter), type(uint256).max);
        token1.approve(address(swapRouter), type(uint256).max);
        vm.stopBroadcast();
        vm.startBroadcast(deployerKey);

        bool usdcIsToken0 = token0.decimals() == 6;
        uint256 amount0 = usdcIsToken0 ? 26_250e6 : 1_050e18;
        uint256 amount1 = usdcIsToken0 ? 1_050e18 : 26_250e6;

        ILeadline.CharterParams memory params = ILeadline.CharterParams({
            key: poolKey,
            marketMaker: marketMaker,
            understudy: understudy,
            quoteIsCurrency1: !usdcIsToken0,
            amount0: amount0,
            amount1: amount1,
            tickLower: -180,
            tickUpper: 180,
            bandTicks: 200,
            minWidth: 120,
            maxWidth: 4000,
            fallbackHalfWidth: 1200,
            targetDepth: 25_000e6,
            uptimeBps: 9000,
            epochLength: 120,
            graceSeconds: 45,
            numEpochs: 30,
            retainerToken: usdcIsToken0 ? address(token0) : address(token1),
            retainerPerEpoch: 500e6
        });
        uint256 charterId = hook.createCharter(params);
        uint256 deployBlock = block.number;

        vm.stopBroadcast();

        console2.log("PoolManager (Unichain Sepolia):", address(poolManager));
        console2.log("LeadlineHook:", address(hook));
        console2.log("TIDE (token0?):", address(tide));
        console2.log("USDC:", address(usdc));
        console2.log("Charter #1 id:", charterId);

        _writeAddressBook(
            address(poolManager),
            address(hook),
            address(swapRouter),
            address(modifyLiquidityRouter),
            address(donateRouter),
            address(token0),
            address(token1),
            poolKey,
            charterId,
            deployBlock
        );
    }

    function _fundWithEth(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        require(ok, "DeployTestnet: ETH funding failed");
    }

    function _writeAddressBook(
        address poolManager,
        address hook,
        address swapRouter,
        address modifyLiquidityRouter,
        address donateRouter,
        address token0,
        address token1,
        PoolKey memory poolKey,
        uint256 charterId,
        uint256 deployBlock
    ) internal {
        string memory json = string.concat(
            "{\n",
            '  "poolManager": "',
            vm.toString(poolManager),
            '",\n',
            '  "hook": "',
            vm.toString(hook),
            '",\n',
            '  "swapRouter": "',
            vm.toString(swapRouter),
            '",\n',
            '  "modifyLiquidityRouter": "',
            vm.toString(modifyLiquidityRouter),
            '",\n',
            '  "donateRouter": "',
            vm.toString(donateRouter),
            '",\n',
            '  "token0": "',
            vm.toString(token0),
            '",\n',
            '  "token1": "',
            vm.toString(token1),
            '",\n',
            '  "poolFee": ',
            vm.toString(uint256(poolKey.fee)),
            ",\n",
            '  "tickSpacing": ',
            vm.toString(int256(poolKey.tickSpacing)),
            ",\n",
            '  "poolId": "',
            vm.toString(PoolId.unwrap(poolKey.toId())),
            '",\n',
            '  "charterId": ',
            vm.toString(charterId),
            ",\n",
            '  "deployBlock": ',
            vm.toString(deployBlock),
            "\n}\n"
        );

        vm.writeFile("script/addresses.testnet.local.json", json);
        console2.log("Wrote script/addresses.testnet.local.json");
    }
}
