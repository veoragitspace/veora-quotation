"use client";

import { Check, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx, inputCls } from "./styles";

/*
 * Style tokens are imported, never re-exported. Re-exporting them from this
 * "use client" module would hand server components a client-reference stub
 * instead of the string — which is exactly what left the quotations search box
 * with no styling. Import them from "@/components/styles".
 */

/**
 * The shared vocabulary of the interface. Every screen is assembled from these,
 * so a spacing or focus-ring decision is made once here rather than 40 times.
 */


// ── layout ─────────────────────────────────────────────────────────────────

export function SectionHead({
  index,
  title,
  right,
  className,
}: {
  index?: string;
  title: string;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("mb-2 flex items-center gap-2.5", className)}>
      {index && <span className="tnum text-[11px] font-semibold text-accent">{index}</span>}
      <h3 className="whitespace-nowrap text-[12px] font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h3>
      <span className="h-px min-w-4 flex-1 bg-slate-200/70" />
      {right}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5", className)}>
      {children}
    </div>
  );
}

export function Row({
  k,
  v,
  muted,
  strong,
  color,
}: {
  k: ReactNode;
  v: ReactNode;
  muted?: boolean;
  strong?: boolean;
  color?: string;
}) {
  return (
    <div
      className={cx(
        "flex justify-between gap-3",
        strong ? "font-bold text-slate-900" : muted ? "text-slate-500" : "text-slate-700",
      )}
    >
      <span>{k}</span>
      <span className="tnum whitespace-nowrap font-medium" style={color ? { color } : undefined}>
        {v}
      </span>
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  accent,
  tint,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: string;
  tint?: string;
}) {
  return (
    <div className={cx("rounded-lg px-2 py-2 text-center", tint ?? "bg-slate-50")}>
      <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">{label}</div>
      <div
        className="tnum display truncate text-base font-bold text-slate-900"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
      {sub && <div className="truncate text-[10px] text-slate-400">{sub}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
      <div className="text-sm font-medium text-slate-700">{title}</div>
      {hint && <div className="mx-auto mt-1 max-w-md text-xs text-slate-500">{hint}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

// ── controls ───────────────────────────────────────────────────────────────

type ButtonProps = {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>;

const VARIANTS: Record<string, string> = {
  primary: "bg-accent text-white hover:bg-accent-dark focus-visible:ring-accent/40",
  secondary:
    "border border-slate-300 bg-white text-slate-700 hover:border-accent hover:text-accent-dark focus-visible:ring-accent/30",
  ghost: "text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-300",
  danger: "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-400",
};

export function Button({
  children,
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors focus:outline-none focus-visible:ring-2",
        size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm",
        VARIANTS[variant],
        "disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx(
        "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        on ? "bg-emerald-600 text-white" : "bg-slate-300 text-slate-600",
      )}
    >
      {on ? "ON" : "OFF"}
    </button>
  );
}

/**
 * Two-step delete. Destructive actions in this app remove real work, so the
 * first click only arms the button; it disarms itself after a few seconds so a
 * half-pressed control never sits there waiting to catch you out.
 */
export function ConfirmDelete({
  onConfirm,
  size = 15,
  label = "Delete",
}: {
  onConfirm: () => void;
  size?: number;
  label?: string;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  if (armed) {
    return (
      <button
        type="button"
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white"
      >
        <Check size={11} /> Sure?
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setArmed(true)}
      aria-label={label}
      title={label}
      className="inline-flex items-center rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
    >
      <Trash2 size={size} />
    </button>
  );
}

export function StatusPill({ status }: { status: string }) {
  const style =
    {
      DRAFT: "bg-slate-200 text-slate-600",
      SENT: "bg-amber-100 text-amber-800",
      ACCEPTED: "bg-emerald-100 text-emerald-700",
      REJECTED: "bg-rose-100 text-rose-700",
      EXPIRED: "bg-slate-200 text-slate-500",
    }[status] ?? "bg-slate-200 text-slate-600";

  const label = status.charAt(0) + status.slice(1).toLowerCase();

  return (
    <span
      className={cx("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", style)}
    >
      {label}
    </span>
  );
}

/** Free-text field with a debounced commit — used everywhere a value autosaves. */
export function DebouncedInput({
  value,
  onCommit,
  delay = 500,
  className,
  ...rest
}: {
  value: string | number;
  onCommit: (next: string) => void;
  delay?: number;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [local, setLocal] = useState(String(value ?? ""));

  /*
   * Re-sync when the value changes underneath us — a save landing, a refresh,
   * a different row expanding into the same component.
   *
   * Adjusting state during render rather than in an effect is React's
   * documented pattern for this: it re-renders immediately with the corrected
   * value instead of painting the stale one first and correcting it after.
   */
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setLocal(String(value ?? ""));
  }

  // Debounced commit. onCommit is deliberately not a dependency: most callers
  // recreate it every render, which would reset the timer on every keystroke
  // and mean it never fires.
  const commitRef = useRef(onCommit);
  useEffect(() => {
    commitRef.current = onCommit;
  });

  useEffect(() => {
    if (local === String(value ?? "")) return;
    const t = setTimeout(() => commitRef.current(local), delay);
    return () => clearTimeout(t);
  }, [local, value, delay]);

  return (
    <input
      {...rest}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      className={className ?? inputCls}
    />
  );
}
