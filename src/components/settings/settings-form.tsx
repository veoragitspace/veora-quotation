"use client";

import { Loader2, Upload, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { PasswordField } from "@/components/password-field";
import { useToast } from "@/components/toast";
import { Button, Card, DebouncedInput, SectionHead } from "@/components/ui";
import { inputCls, labelCls } from "@/components/styles";
import { num } from "@/lib/money";
import { changePasswordAction } from "@/server/actions/auth";
import type { ActionResult } from "@/server/actions/helpers";
import { updateLogoAction, updateSettingsAction } from "@/server/actions/settings";
import type { SettingsDTO } from "@/server/dto";

/** Company identity, quoting defaults, letterhead logo and password. */
export function SettingsForm({ settings }: { settings: SettingsDTO }) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const save = (patch: Parameters<typeof updateSettingsAction>[0]) =>
    start(async () => {
      const res = await updateSettingsAction(patch);
      if (res.ok) router.refresh();
      else toast.error(res.error);
    });

  const onLogoPicked = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_000_000) {
      toast.error("That image is over 1 MB — please use a smaller one.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      start(async () => {
        const res = await updateLogoAction(String(reader.result));
        if (res.ok) {
          toast.success("Logo updated");
          router.refresh();
        } else {
          toast.error(res.error);
        }
      });
    reader.readAsDataURL(file);
  };

  return (
    <>
      <h2 className="display mb-4 text-lg font-semibold text-slate-900">Settings</h2>

      <SectionHead index="01" title="Company — prints on every quotation" />
      <Card className="mb-5 p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="col-span-2">
            <label className={labelCls}>Company name</label>
            <DebouncedInput
              value={settings.companyName}
              placeholder="e.g. Shree Furniture Works"
              onCommit={(companyName) => save({ companyName })}
              className={`${inputCls} font-medium`}
            />
          </div>
          <div>
            <label className={labelCls}>Phone</label>
            <DebouncedInput value={settings.phone} onCommit={(phone) => save({ phone })} />
          </div>
          <div>
            <label className={labelCls}>Email</label>
            <DebouncedInput value={settings.email} onCommit={(email) => save({ email })} />
          </div>
          <div className="col-span-2">
            <label className={labelCls}>Address</label>
            <DebouncedInput
              value={settings.addressLine}
              onCommit={(addressLine) => save({ addressLine })}
            />
          </div>
          <div>
            <label className={labelCls}>City</label>
            <DebouncedInput value={settings.city} onCommit={(city) => save({ city })} />
          </div>
          <div>
            <label className={labelCls}>GSTIN</label>
            <DebouncedInput value={settings.gstin} onCommit={(gstin) => save({ gstin })} />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Letterhead logo
          </div>
          {settings.logoDataUrl ? (
            <div className="flex items-center gap-2">
              <Image
                src={settings.logoDataUrl}
                alt="Company logo"
                width={120}
                height={48}
                unoptimized
                className="h-12 w-auto rounded border border-slate-200 bg-white object-contain p-1"
              />
              <button
                type="button"
                onClick={() =>
                  start(async () => {
                    await updateLogoAction(null);
                    router.refresh();
                  })
                }
                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                title="Remove logo"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-400">None set</span>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(e) => onLogoPicked(e.target.files?.[0])}
          />
          <Button size="sm" onClick={() => fileInput.current?.click()}>
            <Upload size={13} /> {settings.logoDataUrl ? "Replace" : "Upload"}
          </Button>
          <span className="text-[10px] text-slate-400">PNG or JPEG, under 1 MB.</span>
        </div>
      </Card>

      <SectionHead index="02" title="Defaults for new quotations" />
      <Card className="mb-5 p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div>
            <label className={labelCls}>Number prefix</label>
            <DebouncedInput
              value={settings.quotePrefix}
              onCommit={(quotePrefix) => save({ quotePrefix })}
            />
            <p className="mt-1 text-[10px] text-slate-400">
              {settings.quotePrefix || "QT"}-{new Date().getFullYear()}-001
            </p>
          </div>
          <div>
            <label className={labelCls}>Markup %</label>
            <DebouncedInput
              value={settings.defaultMargin}
              type="number"
              step="any"
              onCommit={(v) => save({ defaultMargin: num(v) })}
              className={`${inputCls} tnum`}
            />
          </div>
          <div>
            <label className={labelCls}>GST %</label>
            <DebouncedInput
              value={settings.defaultGstPct}
              type="number"
              step="any"
              onCommit={(v) => save({ defaultGstPct: num(v) })}
              className={`${inputCls} tnum`}
            />
          </div>
          <div>
            <label className={labelCls}>Valid for (days)</label>
            <DebouncedInput
              value={settings.defaultValidity}
              type="number"
              onCommit={(v) => save({ defaultValidity: Math.round(num(v)) || 15 })}
              className={`${inputCls} tnum`}
            />
          </div>
        </div>
        <div className="mt-3">
          <label className={labelCls} htmlFor="overheadLabel">
            What the overhead line is called on the quotation
          </label>
          <DebouncedInput
            value={settings.overheadLabel}
            placeholder="Workshop & project management"
            onCommit={(overheadLabel) => overheadLabel.trim() && save({ overheadLabel })}
          />
          <p className="mt-1 text-[10px] text-slate-400">
            Your fixed costs are quoted as their own line rather than spread across every material
            rate. The client reads this label, so it should describe the work — &ldquo;Workshop
            &amp; project management&rdquo;, &ldquo;Fabrication &amp; supervision&rdquo; — not
            &ldquo;overheads&rdquo;. You can change it per quotation.
          </p>
        </div>

        <div className="mt-3">
          <label className={labelCls} htmlFor="defaultTerms">
            Default terms &amp; conditions
          </label>
          <textarea
            id="defaultTerms"
            rows={5}
            defaultValue={settings.defaultTerms}
            onBlur={(e) => {
              if (e.target.value !== settings.defaultTerms) save({ defaultTerms: e.target.value });
            }}
            className={`${inputCls} text-xs leading-relaxed`}
          />
          <p className="mt-1 text-[10px] text-slate-400">
            Copied into each new quotation, where you can still edit it per job. Saves when you
            click away.
          </p>
        </div>
      </Card>

      <SectionHead index="03" title="Your login" />
      <ChangePassword />
    </>
  );
}

function ChangePassword() {
  const toast = useToast();
  const [result, action, pending] = useActionState<ActionResult | null, FormData>(
    changePasswordAction,
    null,
  );

  // Firing the toast during render would run on every re-render, not once.
  useEffect(() => {
    if (result?.ok) toast.success("Password changed");
  }, [result, toast]);

  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};

  return (
    <Card className="p-3">
      <form action={action} noValidate className="flex flex-wrap items-end gap-2">
        <div className="min-w-[150px] flex-1">
          <PasswordField
            id="current"
            name="current"
            label="Current password"
            autoComplete="current-password"
            error={errors.current}
          />
        </div>
        <div className="min-w-[150px] flex-1">
          <PasswordField
            id="next"
            name="next"
            label="New password"
            autoComplete="new-password"
            error={errors.next}
            hint="8 characters or more."
          />
        </div>
        <div className="min-w-[150px] flex-1">
          <PasswordField
            id="confirm"
            name="confirm"
            label="Confirm"
            autoComplete="new-password"
            error={errors.confirm}
          />
        </div>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending && <Loader2 size={15} className="animate-spin" />}
          Change
        </Button>
      </form>
      {result && !result.ok && (
        <p role="alert" className="mt-2 text-[11px] font-medium text-red-600">
          {result.error}
        </p>
      )}
    </Card>
  );
}
