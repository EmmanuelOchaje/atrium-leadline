"use client";

import { create } from "zustand";

export { DEMO_ROLES, demoPrivateKey, type DemoRole } from "@leadline/sdk";
import type { DemoRole } from "@leadline/sdk";
import { IS_LOCAL } from "./chain";

type DemoState = {
  /** Demo mode is on by default on the local chain — no wallet pop-ups on stage (§11.7). */
  demoMode: boolean;
  role: DemoRole;
  autopilot: boolean;
  drawerOpen: boolean;
  /** Stage mode (key S, §11.7): bigger type, no header, for projectors and recording. */
  stageMode: boolean;
  keymapOpen: boolean;
  setRole: (role: DemoRole) => void;
  setDemoMode: (on: boolean) => void;
  toggleAutopilot: () => void;
  setDrawerOpen: (open: boolean) => void;
  toggleStage: () => void;
  setKeymapOpen: (open: boolean) => void;
};

export const useDemoStore = create<DemoState>((set) => ({
  demoMode: IS_LOCAL,
  role: "marketMaker",
  autopilot: false,
  drawerOpen: false,
  stageMode: false,
  keymapOpen: false,
  setRole: (role) => set({ role }),
  setDemoMode: (on) => set({ demoMode: on }),
  toggleAutopilot: () => set((s) => ({ autopilot: !s.autopilot })),
  setDrawerOpen: (open) => set({ drawerOpen: open }),
  toggleStage: () => set((s) => ({ stageMode: !s.stageMode })),
  setKeymapOpen: (open) => set({ keymapOpen: open }),
}));
