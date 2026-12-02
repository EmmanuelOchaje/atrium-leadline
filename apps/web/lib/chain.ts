import { foundry, unichainSepolia } from "wagmi/chains";
import { addresses as localAddresses, testnetAddresses } from "@leadline/sdk";

/**
 * Which chain the app reads. Local (anvil, 31337) is the default and powers the
 * demo drawer, role switcher and live attack buttons. Set
 * NEXT_PUBLIC_NETWORK=unichain-sepolia for a hosted, read-only view of the
 * testnet deployment; wallets can still act on it.
 */
export const IS_LOCAL = process.env.NEXT_PUBLIC_NETWORK !== "unichain-sepolia";

export const CHAIN = IS_LOCAL ? foundry : unichainSepolia;
export const CHAIN_ID = CHAIN.id;
export type AppChainId = typeof foundry.id | typeof unichainSepolia.id;

export const LOCAL_RPC_URL = "http://127.0.0.1:8545";
export const TESTNET_RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || unichainSepolia.rpcUrls.default.http[0];

export const EXPLORER_URL = "https://unichain-sepolia.blockscout.com";

export const addresses = { ...localAddresses, ...testnetAddresses };
