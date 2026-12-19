"use client";

import { useEffect } from "react";

/**
 * Prevents mouse-wheel scrolling from changing values in focused number inputs.
 */
export function GlobalInputGuards() {
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      const active = document.activeElement as HTMLInputElement | null;
      if (
        active &&
        active.tagName === "INPUT" &&
        active.type === "number" &&
        (target === active || active.contains(target))
      ) {
        active.blur();
      }
    };

    document.addEventListener("wheel", handleWheel, { passive: true });
    return () => {
      document.removeEventListener("wheel", handleWheel);
    };
  }, []);

  return null;
}
