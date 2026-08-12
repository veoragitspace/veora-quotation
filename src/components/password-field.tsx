"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import { inputCls, labelCls } from "./styles";

/**
 * A password input you can look at.
 *
 * Every password in this app is typed on a phone in a workshop or pasted from a
 * message, and "not recognised" is an impossible error to debug blind. The peek
 * toggle turns a guess into a check.
 *
 * It is `type="button"` on purpose — a bare <button> inside a form submits it,
 * which would fire a sign-in attempt every time someone wanted to look.
 */
export function PasswordField({
  name,
  label,
  autoComplete,
  error,
  hint,
  required = true,
  autoFocus,
  id: providedId,
}: {
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  error?: string;
  hint?: string;
  required?: boolean;
  autoFocus?: boolean;
  id?: string;
}) {
  const generatedId = useId();
  const id = providedId ?? `${name}-${generatedId}`;
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label className={labelCls} htmlFor={id}>
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={`${inputCls} pr-9 ${error ? "border-red-400 bg-red-50/40" : ""}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          title={visible ? "Hide password" : "Show password"}
          // tabIndex -1 keeps Tab going straight from the field to Sign in;
          // the control stays reachable by pointer and by screen readers.
          tabIndex={-1}
          className="absolute inset-y-0 right-0 flex items-center rounded-r-lg px-2.5 text-slate-400 transition-colors hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {visible ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>

      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[11px] font-medium text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[10px] text-slate-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
