// Lightweight, reduced-motion-safe React Bits UI primitives for spotlight surfaces,
// shiny badges, animated number transitions and smooth content reveals.

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Respect OS motion preferences so animations never disorient assistive-tech users.
function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * React Bits SpotlightCard: tracks pointer coordinates via CSS custom properties
 * without triggering React re-renders on pointer move.
 */
export function SpotlightCard({
  className = "",
  spotlightColor = "rgba(117, 89, 235, 0.14)",
  children,
}: {
  className?: string;
  spotlightColor?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function updateSpotlight(clientX: number, clientY: number) {
    const element = ref.current;
    if (!element || prefersReducedMotion()) {
      return;
    }
    const rect = element.getBoundingClientRect();
    element.style.setProperty("--spot-x", `${clientX - rect.left}px`);
    element.style.setProperty("--spot-y", `${clientY - rect.top}px`);
    element.style.setProperty("--spot-color", spotlightColor);
  }

  return (
    <div
      ref={ref}
      className={`rb-spotlight ${className}`.trim()}
      onPointerMove={(event) => updateSpotlight(event.clientX, event.clientY)}
    >
      {children}
    </div>
  );
}

/**
 * React Bits ShinyText: sweeps a subtle specular highlight across short status labels.
 */
export function ShinyText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`rb-shiny ${className}`.trim()} data-text={text}>
      {text}
    </span>
  );
}

/**
 * React Bits AnimatedContent: applies a smooth entrance transition without hiding
 * initial SSR content at opacity zero.
 */
export function AnimatedContent({
  children,
  className = "",
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  return (
    <div
      className={`rb-reveal ${className}`.trim()}
      style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  );
}

/**
 * React Bits CountUp adapted for exact scaled bigint currency amounts.
 * Renders the exact target immediately on SSR/mount, then tweens smoothly on edits.
 */
export function CountUpMoney({
  value,
  format,
  durationMs = 320,
}: {
  value: bigint;
  format: (amount: bigint) => string;
  durationMs?: number;
}) {
  const [displayed, setDisplayed] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    const startValue = previous.current;
    previous.current = value;
    if (startValue === value) {
      return;
    }

    const reduceMotion = prefersReducedMotion();
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      if (reduceMotion) {
        setDisplayed(value);
        return;
      }
      const progress = Math.min(1, (now - start) / durationMs);
      // Cubic ease-out matches React Bits CountUp feel while settling cleanly.
      const eased = 1 - Math.pow(1 - progress, 3);
      const scale = 10_000;
      const factor = BigInt(Math.round(eased * scale));
      const next = startValue + ((value - startValue) * factor) / BigInt(scale);
      setDisplayed(progress >= 1 ? value : next);
      if (progress < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  return <>{format(displayed)}</>;
}
