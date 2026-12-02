"use client";

import { motion } from "framer-motion";

/**
 * Route transition. Next re-mounts a template on every navigation, so each
 * page fades up once on arrival. Kept short (260 ms) so it never slows a demo.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
