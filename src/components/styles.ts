/**
 * Shared style tokens and class strings.
 *
 * Deliberately NOT a "use client" module, and deliberately not re-exported from
 * ui.tsx. A plain constant exported from a client module does not cross the
 * boundary as a value — Next replaces it with a client-reference stub, so a
 * server component interpolating it renders the stub's source text as its
 * className and the element ends up with no styling at all. That silently
 * un-styled the search box on the quotations page.
 *
 * Anything a server component might want to import lives here.
 */

export const ACCENT = "#e50914";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/*
 * border-slate-300, not 200. Fields sit on two surfaces: white cards and the
 * warm cream canvas. Against the canvas a slate-200 border on a slate-50 fill
 * is so close in value that a search box reads as plain placeholder text and
 * nobody realises it is a field.
 */
export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-800 placeholder-slate-400 transition-colors focus:border-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50";

export const labelCls =
  "block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1";
