// Minimal useToast hook implementation
import { useCallback } from "react";

/**
 * Simple toast hook that shows an alert and logs to console.
 * Replace with a UI toast library later if needed.
 */
export function useToast() {
  const toast = useCallback(
    (msg: string, type: "info" | "success" | "error" = "info") => {
      // eslint-disable-next-line no-alert
      alert(`[${type.toUpperCase()}] ${msg}`);
      console.log(`[toast ${type}]`, msg);
    },
    []
  );
  return toast;
}
