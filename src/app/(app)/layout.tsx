import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { getSession } from "@/server/auth";
import { db } from "@/server/db";
import { getSettings } from "@/server/queries";

/**
 * Shell for every signed-in screen. Middleware has already redirected anonymous
 * visitors; this second check is what actually guarantees a page never renders
 * without a session, since middleware alone can be bypassed by a misconfigured
 * matcher.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const [settings, draftCount] = await Promise.all([
    getSettings(),
    db.quote.count({ where: { status: "DRAFT", archivedAt: null } }),
  ]);

  return (
    <div className="min-h-screen">
      <AppNav
        companyName={settings.companyName}
        userEmail={session.email}
        draftCount={draftCount}
      />
      <main className="mx-auto max-w-6xl px-4 py-5 pb-28">{children}</main>
    </div>
  );
}
