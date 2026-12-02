"use client";

import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useState } from "react";
import { wagmiConfig } from "../lib/wagmi";
import { Shortcuts } from "../components/Shortcuts";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        {/* "user": every framer-motion animation snaps when the OS asks for reduced motion (§11.2). */}
        <MotionConfig reducedMotion="user">
          {children}
          <Shortcuts />
        </MotionConfig>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
