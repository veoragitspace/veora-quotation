"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui";
import { cx, inputCls, labelCls } from "@/components/styles";
import { PROJECT_TYPES } from "@/lib/project-types";
import { findOrCreateClientAction } from "@/server/actions/clients";
import { createQuoteAction } from "@/server/actions/quotes";
import type { ClientWithStatsDTO } from "@/server/queries";

/**
 * The starting move: what are you building, and who for.
 *
 * Asking for the project type first is not decoration — it decides which rate
 * sections get suggested and which build checklist appears, so getting it up
 * front removes a whole round of hunting later.
 */
export function NewQuoteStarter({ clients }: { clients: ClientWithStatsDTO[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();

  const [type, setType] = useState("");
  const [unitName, setUnitName] = useState("");
  const [clientId, setClientId] = useState("");
  const [newClientName, setNewClientName] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [site, setSite] = useState("");

  const usingExisting = clientId !== "";

  const submit = () => {
    start(async () => {
      let resolvedClientId: string | null = clientId || null;

      if (!resolvedClientId && newClientName.trim()) {
        const res = await findOrCreateClientAction(newClientName.trim(), newClientPhone.trim());
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        resolvedClientId = res.data.id;
      }

      const created = await createQuoteAction({
        projectType: type,
        firstUnitName: unitName.trim() || type,
        clientId: resolvedClientId,
        site: site.trim(),
      });

      if (!created.ok) {
        toast.error(created.error);
        return;
      }
      router.push(`/quotes/${created.data.id}`);
    });
  };

  return (
    <div className="mx-auto max-w-lg pt-2 text-center">
      <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent">
        New quotation
      </div>
      <h2 className="display mt-1 text-2xl font-semibold text-slate-900">
        What are you building?
      </h2>
      <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
        Pick the job type and we line up the right rate sections and a build checklist so nothing
        gets left out of the costing.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PROJECT_TYPES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setType(p.id);
              if (!unitName) setUnitName(p.id === "Other" || p.id === "Full Home" ? "" : `${p.id} 1`);
            }}
            className={cx(
              "rounded-lg border px-2 py-3.5 text-[13px] font-semibold tracking-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              type === p.id
                ? "border-accent bg-accent text-white shadow-sm"
                : "border-slate-300 bg-white text-slate-700 hover:border-accent",
            )}
          >
            {p.id}
          </button>
        ))}
      </div>

      {type && (
        <div className="mt-4 space-y-3 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 ring-slate-900/5">
          <div>
            <label className={labelCls} htmlFor="unitName">
              First unit name
            </label>
            <input
              id="unitName"
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              className={inputCls}
              placeholder={`e.g. ${type} — Master`}
            />
            <p className="mt-1 text-[10px] text-slate-400">
              You can add more units later — Vanity 1 … Vanity 6 all live inside one quotation, each
              with its own subtotal.
            </p>
          </div>

          {clients.length > 0 && (
            <div>
              <label className={labelCls} htmlFor="clientId">
                Client
              </label>
              <select
                id="clientId"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={inputCls}
              >
                <option value="">＋ New client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.phone ? ` · ${c.phone}` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!usingExisting && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls} htmlFor="clientName">
                  Client name
                </label>
                <input
                  id="clientName"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className={inputCls}
                  placeholder="e.g. Mr. Sharma"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="clientPhone">
                  Phone
                </label>
                <input
                  id="clientPhone"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  className={inputCls}
                  placeholder="Optional"
                />
              </div>
            </div>
          )}

          <div>
            <label className={labelCls} htmlFor="site">
              Site / project
            </label>
            <input
              id="site"
              value={site}
              onChange={(e) => setSite(e.target.value)}
              className={inputCls}
              placeholder="e.g. Villa 12 — 6 bathroom vanities"
            />
          </div>

          <Button
            type="button"
            variant="primary"
            onClick={submit}
            disabled={pending}
            className="w-full rounded-full py-2.5"
          >
            {pending ? <Loader2 size={15} className="animate-spin" /> : null}
            {pending ? "Creating…" : "Start building"}
            {!pending && <ArrowRight size={15} />}
          </Button>
        </div>
      )}
    </div>
  );
}
