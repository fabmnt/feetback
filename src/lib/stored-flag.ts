"use client";

import { useSyncExternalStore } from "react";

const CHANGE_EVENT = "feetback-stored-flag";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Storage can throw in private windows or when site data is blocked. */
function readFlag(key: string) {
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

/** A boolean remembered in this browser; false until hydration. */
export function useStoredFlag(key: string) {
  const value = useSyncExternalStore(
    subscribe,
    () => readFlag(key),
    () => false,
  );
  const setValue = (nextValue: boolean) => {
    try {
      window.localStorage.setItem(key, String(nextValue));
    } catch {
      return;
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return [value, setValue] as const;
}
