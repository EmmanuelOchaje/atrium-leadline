"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useDemoStore } from "../lib/demo";
import { EASE_OUT } from "../lib/motion";

const KEYS: { key: string; does: string }[] = [
  { key: "D", does: "Open or close the demo drawer (console page, local chain)" },
  { key: "S", does: "Stage mode: bigger type, header hidden, for projectors and recording" },
  { key: "?", does: "Show or hide this keyboard map" },
  { key: "Esc", does: "Close the keyboard map, or leave stage mode" },
];

function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

/**
 * Global shortcuts (§11.7): S toggles stage mode, ? shows the keyboard map.
 * D lives in DemoDrawer because the drawer only exists on the console.
 */
export function Shortcuts() {
  const { stageMode, toggleStage, keymapOpen, setKeymapOpen } = useDemoStore();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (e.key === "?") {
        setKeymapOpen(!keymapOpen);
      } else if (e.key.toLowerCase() === "s") {
        toggleStage();
      } else if (e.key === "Escape") {
        if (keymapOpen) setKeymapOpen(false);
        else if (stageMode) toggleStage();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keymapOpen, setKeymapOpen, stageMode, toggleStage]);

  // Stage mode is a document-level switch so every page picks it up from CSS.
  useEffect(() => {
    const root = document.documentElement;
    if (stageMode) root.dataset.stage = "on";
    else delete root.dataset.stage;
  }, [stageMode]);

  return (
    <>
      <AnimatePresence>
        {stageMode && (
          <motion.button
            key="stage-chip"
            type="button"
            onClick={toggleStage}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 0.55, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            whileHover={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            style={{
              position: "fixed",
              left: 16,
              bottom: 16,
              zIndex: 60,
              padding: "6px 12px",
              borderRadius: 999,
              background: "rgba(10,10,31,0.85)",
              border: "1px solid rgba(255,255,255,0.14)",
              color: "#9AAAB8",
              fontSize: 12,
            }}
          >
            Stage mode, press S to leave
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {keymapOpen && (
          <motion.div
            key="keymap-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setKeymapOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 70,
              display: "grid",
              placeItems: "center",
              padding: 16,
              background: "rgba(6,6,26,0.6)",
            }}
          >
            <motion.div
              role="dialog"
              aria-label="Keyboard map"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              style={{
                width: "min(440px, 100%)",
                padding: 24,
                borderRadius: 24,
                background: "linear-gradient(180deg, #11112C, #0A0A1F)",
                border: "1px solid rgba(255,255,255,0.12)",
                boxShadow: "0 24px 64px rgba(0,0,0,0.5)",
                color: "#FFFFFF",
              }}
            >
              <h2 style={{ margin: "0 0 16px", fontSize: 20, fontWeight: 700 }}>Keyboard map</h2>
              <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "12px 16px", margin: 0 }}>
                {KEYS.map((k) => (
                  <div key={k.key} style={{ display: "contents" }}>
                    <dt>
                      <kbd
                        style={{
                          display: "inline-block",
                          minWidth: 32,
                          padding: "3px 8px",
                          borderRadius: 6,
                          border: "1px solid rgba(255,255,255,0.2)",
                          background: "rgba(255,255,255,0.06)",
                          fontFamily: "inherit",
                          fontSize: 13,
                          textAlign: "center",
                        }}
                      >
                        {k.key}
                      </kbd>
                    </dt>
                    <dd style={{ margin: 0, fontSize: 14, color: "#B9CAD6", lineHeight: "22px" }}>{k.does}</dd>
                  </div>
                ))}
              </dl>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
