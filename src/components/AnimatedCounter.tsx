"use client";

import { useEffect, useState } from "react";

export function AnimatedCounter({
  value,
  format,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      setDisplayValue(value);
      return;
    }

    const startValue = displayValue;
    if (startValue === value) return;

    let frameId = 0;
    const duration = 380;
    const startTime = performance.now();

    function step(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startValue + (value - startValue) * eased);
      setDisplayValue(next);
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    }

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <span>{format ? format(displayValue) : displayValue.toLocaleString()}</span>;
}
