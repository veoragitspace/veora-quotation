import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth-forms";
import { needsSetup } from "@/server/auth";
import { getSettings } from "@/server/queries";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await needsSetup()) redirect("/setup");
  const settings = await getSettings();

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent">
            Costing &amp; Quotation
          </div>
          <h1 className="display mt-1 text-2xl font-bold text-slate-900">
            {settings.companyName || "Veora Quotation"}
          </h1>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
          <Suspense fallback={<div className="h-52 animate-pulse rounded-lg bg-slate-100" />}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
