import { type EffectCallback, useEffect } from "react";

/** Runs a one-time external synchronization effect on mount. */
export function useMountEffect(effect: EffectCallback) {
  useEffect(effect, []);
}
