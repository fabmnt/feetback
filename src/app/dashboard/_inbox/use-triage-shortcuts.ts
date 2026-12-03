"use client";

import { useEffect } from "react";

const IGNORED_TARGETS =
  "input, textarea, select, [contenteditable], [role=dialog], [role=listbox], [role=combobox]";

function isShortcutAllowed(event: KeyboardEvent) {
  const isTyping =
    event.target instanceof Element &&
    event.target.closest(IGNORED_TARGETS) !== null;
  const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
  return !isTyping && !hasModifier && !event.defaultPrevented;
}

/** J and K move through the issues, / focuses the search. */
export function useTriageShortcuts(handlers: {
  onMove: (step: 1 | -1) => void;
  onSearch: () => void;
}) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (!isShortcutAllowed(event)) {
        return;
      }

      if (event.key === "j") {
        handlers.onMove(1);
      } else if (event.key === "k") {
        handlers.onMove(-1);
      } else if (event.key === "/") {
        event.preventDefault();
        handlers.onSearch();
      }
    };

    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [handlers]);
}
