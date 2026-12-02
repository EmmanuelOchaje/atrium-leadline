// Unichain Sepolia (chain 1301) deployment from script/DeployTestnet.s.sol, 1 Dec 2026.
// Kept apart from addresses.ts because DeployLocal.s.sol regenerates that file.
export const testnetAddresses = {
  1301: {
    poolManager: "0x00B036B58a818B1BC34d502D3fE730Db729e62AC",
    hook: "0x803969DD2c46e560b0e3dE36DaCBa1A53aa14060",
    swapRouter: "0x10d80b303f48aa2A97d28639949476E27145496e",
    modifyLiquidityRouter: "0xE8A9d02C3Bd7aE83a93f233D19f136D2BB71d092",
    token0: "0xD84d2bEd5ef18958F035A2FaBE2f523e2b5cE1B1",
    token1: "0xf5De18F19723488F0036AEd46190ee8E74286682",
    poolFee: 3000,
    tickSpacing: 60,
    poolId: "0xeef7aa4da7c6d2278db8b21ee260c147bccec9d69afae93510ec2499b1447ef7",
    charterId: 1,
    deployBlock: 69265408,
  },
} as const;
