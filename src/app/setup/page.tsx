import { redirect } from "next/navigation";
import { SetupForm } from "@/components/auth-forms";
import { needsSetup } from "@/server/auth";

export const metadata = { title: "Set up" };

export default async function SetupPage() {
  // Once a login exists this page is closed forever — otherwise it would be a
  // permanent unauthenticated route for creating an account.
  if (!(await needsSetup())) redirect("/login");

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent">
            First run
          </div>
          <h1 className="display mt-1 text-2xl font-bold text-slate-900">
            Set up your workspace
          </h1>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            One login for the workshop. Your rate master is already loaded with a starting library
            you can edit — nothing here is shared with anyone else.
          </p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
          <SetupForm />
        </div>
      </div>
    </main>
  );
}
