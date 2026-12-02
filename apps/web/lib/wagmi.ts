import { createConfig, http, injected } from "wagmi";
import { foundry, unichainSepolia } from "wagmi/chains";
import { IS_LOCAL, LOCAL_RPC_URL, TESTNET_RPC_URL } from "./chain";

// The first chain is the default for reads that don't name one.
// `foundry` is chain id 31337, anvil's default local chain.
export const wagmiConfig = createConfig({
  chains: IS_LOCAL ? [foundry, unichainSepolia] : [unichainSepolia, foundry],
  connectors: [injected()],
  transports: {
    [foundry.id]: http(LOCAL_RPC_URL),
    [unichainSepolia.id]: http(TESTNET_RPC_URL),
  },
  ssr: true,
});
