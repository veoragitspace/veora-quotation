"use client";

import { ChevronDown, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useToast } from "@/components/toast";
import { Button, Card, ConfirmDelete, DebouncedInput, EmptyState } from "@/components/ui";
import { cx, inputCls, labelCls } from "@/components/styles";
import { fmt } from "@/lib/money";
import {
  archiveClientAction,
  createClientAction,
  updateClientAction,
} from "@/server/actions/clients";
import type { ClientWithStatsDTO } from "@/server/queries";

/** Contacts, reused across quotations, with what each one is actually worth. */
export function ClientsManager({ clients }: { clients: ClientWithStatsDTO[] }) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();

  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (done) toast.success(done);
        router.refresh();
      } else {
        toast.error(res.error ?? "That did not work.");
      }
    });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      `${c.name} ${c.phone} ${c.email} ${c.address}`.toLowerCase().includes(q),
    );
  }, [clients, search]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="display mr-auto text-lg font-semibold text-slate-900">Clients</h2>
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, phone, email…"
            aria-label="Search clients"
            className={`${inputCls} w-52 pl-8`}
          />
        </div>
        <Button variant="primary" className="rounded-full" onClick={() => setAdding((v) => !v)}>
          <Plus size={15} /> New client
        </Button>
      </div>

      {adding && (
        <Card className="mb-3 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[160px] flex-1">
              <label className={labelCls}>Name</label>
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Mr. Sharma"
                className={inputCls}
              />
            </div>
            <div className="w-40">
              <label className={labelCls}>Phone</label>
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className={inputCls}
              />
            </div>
            <Button
              variant="primary"
              disabled={!newName.trim()}
              onClick={() =>
                run(async () => {
                  const res = await createClientAction({
                    name: newName.trim(),
                    phone: newPhone.trim(),
                  });
                  if (res.ok) {
                    setNewName("");
                    setNewPhone("");
                    setAdding(false);
                  }
                  return res;
                }, "Client added")
              }
            >
              Save
            </Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {visible.length === 0 && (
        <EmptyState
          title={search ? `Nothing matches “${search}”` : "No clients yet"}
          hint={
            search
              ? "Try a shorter search."
              : "Clients are created automatically when you start a quotation, or add one here."
          }
        />
      )}

      <Card className="overflow-hidden">
        {visible.map((c) => {
          const expanded = expandedId === c.id;
          return (
            <div key={c.id} className="border-b border-slate-100 last:border-0">
              <div
                role="button"
                tabIndex={0}
                onClick={() => setExpandedId(expanded ? null : c.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setExpandedId(expanded ? null : c.id);
                  }
                }}
                className={cx(
                  "flex cursor-pointer items-center gap-2 px-3 py-2.5 transition-colors hover:bg-slate-50",
                  expanded && "bg-red-50/60",
                )}
              >
                <ChevronDown
                  size={14}
                  className={cx(
                    "shrink-0 text-slate-400 transition-transform",
                    expanded ? "" : "-rotate-90",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">{c.name}</div>
                  <div className="truncate text-xs text-slate-500">
                    {[c.phone, c.email].filter(Boolean).join(" · ") || "No contact details"}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="tnum text-sm font-semibold text-slate-900">
                    {c.wonValue > 0 ? fmt(c.wonValue) : "—"}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {c.quoteCount} quotation{c.quoteCount === 1 ? "" : "s"}
                    {c.wonValue > 0 ? " · won" : ""}
                  </div>
                </div>
              </div>

              {expanded && (
                <div className="border-t border-red-100 bg-red-50/40 px-3 py-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="col-span-2">
                      <label className={labelCls}>Name</label>
                      <DebouncedInput
                        value={c.name}
                        onCommit={(name) => run(() => updateClientAction({ id: c.id, name }))}
                        className={`${inputCls} font-medium`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Phone</label>
                      <DebouncedInput
                        value={c.phone}
                        onCommit={(phone) => run(() => updateClientAction({ id: c.id, phone }))}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Email</label>
                      <DebouncedInput
                        value={c.email}
                        onCommit={(email) => run(() => updateClientAction({ id: c.id, email }))}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-4">
                      <label className={labelCls}>Address</label>
                      <DebouncedInput
                        value={c.address}
                        onCommit={(address) => run(() => updateClientAction({ id: c.id, address }))}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-4">
                      <label className={labelCls}>Notes</label>
                      <DebouncedInput
                        value={c.notes}
                        placeholder="Site access, who decides, payment habits…"
                        onCommit={(notes) => run(() => updateClientAction({ id: c.id, notes }))}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/quotes?q=${encodeURIComponent(c.name)}`}
                      className="text-xs font-semibold text-accent underline decoration-dotted"
                    >
                      See their quotations
                    </Link>
                    <ConfirmDelete
                      label="Archive this client"
                      onConfirm={() => run(() => archiveClientAction(c.id), "Client archived")}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </>
  );
}
