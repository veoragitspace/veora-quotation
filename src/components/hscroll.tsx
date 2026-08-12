"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "./styles";

/**
 * A horizontally scrolling strip that admits it is scrolling.
 *
 * The rate master has fourteen sections and a quotation can have a dozen units;
 * on any normal screen some of them are off the edge. macOS hides scrollbars
 * until you scroll, so without a cue the hidden items simply do not exist as
 * far as the user is concerned. This fades whichever edge has more content
 * behind it, and drops the fade once you reach the end.
 */
export function HScroll({
  children,
  className,
  label,
  /** Tailwind `from-*` colour of the fade — match the surface behind the strip. */
  fadeFrom = "from-[color:var(--color-canvas)]",
}: {
  children: ReactNode;
  className?: string;
  label?: string;
  fadeFrom?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // 4px of slack: sub-pixel layout means scrollLeft rarely hits 0 exactly.
    setEdges({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Measured after paint rather than synchronously in the effect body, so the
    // first render does not immediately schedule a second one.
    const frame = requestAnimationFrame(measure);
    el.addEventListener("scroll", measure, { passive: true });

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [measure]);

  return (
    <div className="relative">
      <div
        ref={ref}
        role={label ? "group" : undefined}
        aria-label={label}
        className={cx("overflow-x-auto [scrollbar-width:thin]", className)}
      >
        {children}
      </div>

      {/* Purely decorative: the strip itself remains keyboard-scrollable. */}
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r to-transparent transition-opacity duration-150",
          fadeFrom,
          edges.left ? "opacity-100" : "opacity-0",
        )}
      />
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l to-transparent transition-opacity duration-150",
          fadeFrom,
          edges.right ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}
