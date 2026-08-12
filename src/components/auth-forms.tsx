"use client";

import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { loginAction, setupAction } from "@/server/actions/auth";
import type { ActionResult } from "@/server/actions/helpers";
import { PasswordField } from "./password-field";
import { Button } from "./ui";
import { inputCls, labelCls } from "./styles";

/**
 * Sign-in and first-run setup.
 *
 * Both forms carry `noValidate`. The browser's built-in validation blocks the
 * submit and shows a tooltip that vanishes on the next click — so a bad email
 * or an empty password produced no lasting message anywhere on the page, and
 * nothing in the DOM to read out. Turning it off routes every failure through
 * the same server-side rules, which always render an error next to the field.
 */

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-[11px] font-medium text-red-600">
      {message}
    </p>
  );
}

function FormError({ result }: { result: ActionResult | null }) {
  if (!result || result.ok || !result.error) return null;
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
    >
      <AlertCircle size={14} className="mt-px shrink-0" />
      <span>{result.error}</span>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [result, action, pending] = useActionState<ActionResult | null, FormData>(
    loginAction,
    null,
  );

  /*
   * React resets an uncontrolled form once the action resolves, so a rejected
   * attempt wiped the email too and you had to type it again every try. Holding
   * it in state keeps it. The password is deliberately left uncontrolled and so
   * still clears — retyping it is the point, and echoing one back through a
   * server response is a habit worth not forming.
   */
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (result?.ok) {
      // Only ever bounce to an in-app path — an attacker-supplied `next` must
      // not be able to turn the login page into an open redirect.
      const next = params.get("next");
      const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      router.replace(safe);
      router.refresh();
    }
  }, [result, router, params]);

  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};

  return (
    <form action={action} noValidate className="space-y-3">
      <FormError result={result} />

      <div>
        <label className={labelCls} htmlFor="email">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "email-error" : undefined}
          className={`${inputCls} ${errors.email ? "border-red-400 bg-red-50/40" : ""}`}
          placeholder="you@yourworkshop.com"
        />
        <FieldError id="email-error" message={errors.email} />
      </div>

      <PasswordField
        id="password"
        name="password"
        label="Password"
        autoComplete="current-password"
        error={errors.password}
      />

      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SetupForm() {
  const router = useRouter();
  const [result, action, pending] = useActionState<ActionResult | null, FormData>(
    setupAction,
    null,
  );

  useEffect(() => {
    if (result?.ok) {
      router.replace("/");
      router.refresh();
    }
  }, [result, router]);

  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};

  // Same reasoning as the login form: a rejected attempt must not wipe the
  // details someone just typed.
  const [fields, setFields] = useState({ companyName: "", name: "", email: "" });
  const bind = (key: keyof typeof fields) => ({
    value: fields[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setFields((f) => ({ ...f, [key]: e.target.value })),
  });

  return (
    <form action={action} noValidate className="space-y-3">
      <FormError result={result} />

      <div>
        <label className={labelCls} htmlFor="companyName">
          Your workshop / company name
        </label>
        <input
          id="companyName"
          name="companyName"
          className={inputCls}
          placeholder="e.g. Shree Furniture Works"
          autoFocus
          {...bind("companyName")}
        />
        <p className="mt-1 text-[10px] text-slate-400">Prints at the top of every quotation.</p>
      </div>

      <div>
        <label className={labelCls} htmlFor="name">
          Your name
        </label>
        <input
          id="name"
          name="name"
          className={inputCls}
          placeholder="e.g. Dwij Sharma"
          {...bind("name")}
        />
      </div>

      <div>
        <label className={labelCls} htmlFor="setup-email">
          Email
        </label>
        <input
          id="setup-email"
          name="email"
          type="email"
          autoComplete="username"
          {...bind("email")}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "setup-email-error" : undefined}
          className={`${inputCls} ${errors.email ? "border-red-400 bg-red-50/40" : ""}`}
        />
        <FieldError id="setup-email-error" message={errors.email} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <PasswordField
          id="setup-password"
          name="password"
          label="Password"
          autoComplete="new-password"
          error={errors.password}
          hint="8 characters or more."
        />
        <PasswordField
          id="setup-confirm"
          name="confirm"
          label="Confirm"
          autoComplete="new-password"
          error={errors.confirm}
        />
      </div>

      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending && <Loader2 size={15} className="animate-spin" />}
        {pending ? "Creating…" : "Create my workspace"}
      </Button>
    </form>
  );
}
