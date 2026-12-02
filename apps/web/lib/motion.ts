import type { Transition } from "framer-motion";

/** The lead-weight spring from BUILD.md §11.2: every depth update settles with this. */
export const LEAD_SPRING: Transition = { type: "spring", stiffness: 170, damping: 22 };

/** Ease-out used for user-triggered UI (drawers, result reveals). */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
