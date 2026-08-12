"use client";

import {
  CircleSlash,
  Cloud,
  CloudOff,
  Copy,
  FileText,
  History,
  Loader2,
  Lock,
  Plus,
  Send,
  Trophy,
  Unlock,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { HScroll } from "@/components/hscroll";
import { useToast } from "@/components/toast";
import { Button, Card, ConfirmDelete, SectionHead, StatusPill } from "@/components/ui";
import { cx, inputCls, labelCls } from "@/components/styles";
import { fmt } from "@/lib/money";
import { PROJECT_TYPES, suggestedSections } from "@/lib/project-types";
import { uid } from "@/lib/uid";
import { findOrCreateClientAction } from "@/server/actions/clients";
import {
  createRevisionAction,
  saveRevisionAction,
  sendQuoteAction,
  setQuoteStatusAction,
  unlockRevisionAction,
  updateQuoteMetaAction,
} from "@/server/actions/quotes";
import type { CatalogItemDTO, QuoteDTO, QuoteRevisionDTO, SectionDTO, SettingsDTO } from "@/server/dto";
import type { ClientWithStatsDTO } from "@/server/queries";
import { Checklist } from "./checklist";
import { CostingPanel } from "./costing-panel";
import { LineCard } from "./line-card";
import { QuickAdd } from "./quick-add";
import { QuotePreview, type PreviewMode } from "./preview";
import {
  draftFromRevision,
  draftToPayload,
  draftTotals,
  lineCount,
  unitTotal,
  type Draft,
  type DraftLine,
  type DraftUnit,
} from "./types";

type SaveStatus = "saved" | "dirty" | "saving" | "error";

const AUTOSAVE_MS = 900;

export function QuoteBuilder({
  quote,
  revision,
  sections,
  clients,
  settings,
  overhead,
}: {
  quote: QuoteDTO;
  revision: QuoteRevisionDTO;
  sections: SectionDTO[];
  clients: ClientWithStatsDTO[];
  settings: SettingsDTO;
  overhead: { monthly: number; divisor: number; perDay: number };
}) {
  const router = useRouter();
  const toast = useToast();
  const [lifecyclePending, startLifecycle] = useTransition();

  const readOnly = revision.locked;

  const [draft, setDraft] = useState<Draft>(() => draftFromRevision(revision));
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [activeUnitId, setActiveUnitId] = useState<string | null>(
    revision.units[0]?.id ?? null,
  );
  const [quickSectionId, setQuickSectionId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Re-seed when the server hands us a different revision (new Rev created,
  // an older one opened). Keyed on id so an ordinary refresh does not clobber
  // in-flight edits.
  const seededFor = useRef(revision.id);
  useEffect(() => {
    if (seededFor.current === revision.id) return;
    seededFor.current = revision.id;
    setDraft(draftFromRevision(revision));
    setActiveUnitId(revision.units[0]?.id ?? null);
    setStatus("saved");
  }, [revision]);

  const totals = useMemo(
    () => draftTotals(draft, { monthly: overhead.monthly, divisor: overhead.divisor }),
    [draft, overhead.monthly, overhead.divisor],
  );

  const unit = draft.units.find((u) => u.id === activeUnitId) ?? draft.units[0] ?? null;
  const totalLines = lineCount(draft);

  // ── autosave ─────────────────────────────────────────────────────────────

  const save = useCallback(
    async (snapshot: Draft) => {
      if (readOnly) return true;
      setStatus("saving");
      const res = await saveRevisionAction(revision.id, draftToPayload(snapshot));
      if (res.ok) {
        setStatus("saved");
        return true;
      }
      setStatus("error");
      toast.error(res.error);
      return false;
    },
    [readOnly, revision.id, toast],
  );

  /*
   * Debounce: every edit marks the draft dirty, and this effect schedules the
   * write. The draft being saved is captured in the closure rather than read
   * from a ref, so a save can never pick up a half-applied later edit.
   *
   * Nothing sets state in the effect body — `dirty` is set by the mutation
   * helpers below, where the user's action actually happens.
   */
  useEffect(() => {
    if (readOnly || status !== "dirty") return;
    const snapshot = draft;
    const t = setTimeout(() => void save(snapshot), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [draft, status, readOnly, save]);

  // Closing the tab mid-save would lose the last few edits silently.
  useEffect(() => {
    if (status === "saved") return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [status]);

  /** Push pending edits before anything that reads back from the server. */
  const flush = useCallback(async () => {
    if (readOnly || status === "saved") return true;
    return save(draft);
  }, [readOnly, status, save, draft]);

  // ── draft mutations ──────────────────────────────────────────────────────

  /** The single entry point for changing the draft: edit, then mark dirty. */
  const editDraft = useCallback((updater: (d: Draft) => Draft) => {
    setDraft(updater);
    setStatus("dirty");
  }, []);

  const patchDraft = (patch: Partial<Draft>) => editDraft((d) => ({ ...d, ...patch }));

  const patchUnit = (unitId: string, patch: Partial<DraftUnit>) =>
    editDraft((d) => ({
      ...d,
      units: d.units.map((u) => (u.id === unitId ? { ...u, ...patch } : u)),
    }));

  const addUnit = () => {
    const created: DraftUnit = {
      id: uid(),
      name: `${quote.projectType || "Unit"} ${draft.units.length + 1}`,
      type: quote.projectType || "Other",
      lines: [],
    };
    editDraft((d) => ({ ...d, units: [...d.units, created] }));
    setActiveUnitId(created.id);
  };

  const duplicateUnit = (unitId: string) => {
    editDraft((d) => {
      const source = d.units.find((u) => u.id === unitId);
      if (!source) return d;
      const copy: DraftUnit = {
        ...source,
        id: uid(),
        name: `${source.name} (copy)`,
        lines: source.lines.map((l) => ({ ...l, id: uid() })),
      };
      return { ...d, units: [...d.units, copy] };
    });
    toast.success("Unit duplicated — rename it and adjust the sizes");
  };

  const deleteUnit = (unitId: string) => {
    editDraft((d) => ({ ...d, units: d.units.filter((u) => u.id !== unitId) }));
    setActiveUnitId(null);
  };

  const addLine = (section: SectionDTO, item: CatalogItemDTO) => {
    if (!unit) {
      toast.error("Add a unit first.");
      return;
    }
    const line: DraftLine = {
      id: uid(),
      catalogItemId: item.id,
      sectionLabel: `${section.num} ${section.name}`,
      name: item.name,
      attrsText: item.attrsText,
      note: "",
      uom: item.unit as DraftLine["uom"],
      w: "",
      h: "",
      nos: item.unit === "sqft" ? "1" : "",
      qty: "1",
      rate: String(item.rate),
    };
    patchUnit(unit.id, { lines: [...unit.lines, line] });
    toast.success(`Added to ${unit.name}`);
  };

  const patchLine = (unitId: string, lineId: string, patch: Partial<DraftLine>) =>
    editDraft((d) => ({
      ...d,
      units: d.units.map((u) =>
        u.id === unitId
          ? { ...u, lines: u.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)) }
          : u,
      ),
    }));

  const duplicateLine = (unitId: string, index: number) =>
    editDraft((d) => ({
      ...d,
      units: d.units.map((u) => {
        if (u.id !== unitId) return u;
        const source = u.lines[index];
        return {
          ...u,
          lines: [
            ...u.lines.slice(0, index + 1),
            { ...source, id: uid() },
            ...u.lines.slice(index + 1),
          ],
        };
      }),
    }));

  const deleteLine = (unitId: string, lineId: string) =>
    editDraft((d) => ({
      ...d,
      units: d.units.map((u) =>
        u.id === unitId ? { ...u, lines: u.lines.filter((l) => l.id !== lineId) } : u,
      ),
    }));

  // ── lifecycle ────────────────────────────────────────────────────────────

  const runLifecycle = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    startLifecycle(async () => {
      if (!(await flush())) return;
      const res = await fn();
      if (res.ok) {
        toast.success(done);
        router.refresh();
      } else {
        toast.error(res.error ?? "That did not work.");
      }
    });

  const pdfHref = (mode: PreviewMode) =>
    `/api/quotes/${quote.id}/pdf?mode=${mode}&revision=${revision.id}`;

  const suggested = suggestedSections(unit?.type ?? quote.projectType);

  return (
    <>
      {/* ── header ── */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="display flex flex-wrap items-baseline gap-2 text-lg font-semibold text-slate-900">
          {quote.qno ?? "Draft"}
          <StatusPill status={quote.status} />
          {quote.revisions.length > 1 && (
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              Rev {revision.label}
            </span>
          )}
        </h2>
        <SaveIndicator status={status} readOnly={readOnly} />
      </div>

      {readOnly && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
          <Lock size={14} className="shrink-0" />
          <span className="flex-1">
            Revision {revision.label} was sent on{" "}
            {revision.sentAt
              ? new Date(revision.sentAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "—"}
            , so it is locked. This is exactly what the client received.
          </span>
          <Button
            size="sm"
            disabled={lifecyclePending}
            onClick={() =>
              runLifecycle(
                () => createRevisionAction(quote.id),
                `Revision created — edit it and send again`,
              )
            }
          >
            <Plus size={13} /> New revision
          </Button>
          {quote.status === "SENT" && (
            <Button
              size="sm"
              variant="ghost"
              disabled={lifecyclePending}
              onClick={() =>
                runLifecycle(() => unlockRevisionAction(quote.id), "Reopened for editing")
              }
            >
              <Unlock size={13} /> Sent by mistake
            </Button>
          )}
        </div>
      )}

      {quote.revisions.length > 1 && (
        <RevisionStrip quote={quote} currentId={revision.id} />
      )}

      {/* ── 01 client & job ── */}
      <QuoteMetaCard
        quote={quote}
        clients={clients}
        onSaved={() => router.refresh()}
      />

      {/* ── 02 units ── */}
      <div className="mb-3">
        <SectionHead
          index="02"
          title={`Units (${draft.units.length})`}
          right={
            <span className="whitespace-nowrap text-[10px] text-slate-400">
              each prints its own subtotal
            </span>
          }
        />
        <HScroll className="-mx-4 px-4" label="Units in this quotation">
          <div className="flex w-max gap-2 pb-1">
            {draft.units.map((u) => {
              const active = unit?.id === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setActiveUnitId(u.id)}
                  className={cx(
                    "flex flex-col items-start whitespace-nowrap rounded-lg border px-3 py-1.5 text-left transition-colors",
                    active
                      ? "border-accent bg-accent text-white shadow-sm"
                      : "border-slate-300 bg-white text-slate-700 hover:border-accent",
                  )}
                >
                  <span className="text-sm font-semibold">{u.name}</span>
                  <span className={cx("tnum text-[11px]", active ? "text-red-100" : "text-slate-500")}>
                    {u.lines.length} item{u.lines.length === 1 ? "" : "s"} · {fmt(unitTotal(u))}
                  </span>
                </button>
              );
            })}
            {!readOnly && (
              <button
                type="button"
                onClick={addUnit}
                className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-dashed border-slate-400 px-3 py-1.5 text-sm text-slate-500 transition-colors hover:border-accent hover:text-accent"
              >
                <Plus size={14} /> Add unit
              </button>
            )}
          </div>
        </HScroll>
      </div>

      {unit && (
        <Card className="mb-3 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[140px] flex-1">
              <label className={labelCls} htmlFor="unitName">
                Unit name
              </label>
              <input
                id="unitName"
                value={unit.name}
                disabled={readOnly}
                onChange={(e) => patchUnit(unit.id, { name: e.target.value })}
                className={`${inputCls} font-semibold`}
              />
            </div>
            <div className="w-40">
              <label className={labelCls} htmlFor="unitType">
                Type
              </label>
              <select
                id="unitType"
                value={unit.type}
                disabled={readOnly}
                onChange={(e) => patchUnit(unit.id, { type: e.target.value })}
                className={inputCls}
              >
                {PROJECT_TYPES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id}
                  </option>
                ))}
              </select>
            </div>
            {!readOnly && (
              <>
                <Button size="sm" onClick={() => duplicateUnit(unit.id)} className="py-2">
                  <Copy size={13} /> Duplicate
                </Button>
                {draft.units.length > 1 && (
                  <ConfirmDelete
                    label="Remove this unit"
                    onConfirm={() => deleteUnit(unit.id)}
                  />
                )}
              </>
            )}
          </div>
        </Card>
      )}

      {/* ── 03 items ── */}
      {unit && (
        <>
          <SectionHead index="03" title={`Items in ${unit.name}`} className="mt-5" />
          <Checklist
            unit={unit}
            sections={sections}
            onPickSection={setQuickSectionId}
            readOnly={readOnly}
          />
          {!readOnly && (
            <QuickAdd
              sections={sections}
              suggested={suggested}
              selectedSectionId={quickSectionId}
              onSelectSection={setQuickSectionId}
              onAdd={addLine}
              unitName={unit.name}
            />
          )}

          <div className="mt-3 space-y-2">
            {unit.lines.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                <b>{unit.name}</b> has nothing costed yet
                {readOnly ? "." : " — pick items from the list above."}
              </div>
            )}
            {unit.lines.map((line, i) => (
              <LineCard
                key={line.id}
                line={line}
                index={i}
                readOnly={readOnly}
                onChange={(patch) => patchLine(unit.id, line.id, patch)}
                onDuplicate={() => duplicateLine(unit.id, i)}
                onDelete={() => deleteLine(unit.id, line.id)}
              />
            ))}
          </div>
        </>
      )}

      {/* ── 04 costing ── */}
      <SectionHead index="04" title="Costing & margin" className="mt-5" />
      <CostingPanel
        draft={draft}
        totals={totals}
        overhead={overhead}
        readOnly={readOnly}
        onChange={patchDraft}
      />

      {/* ── sticky actions ── */}
      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <div className="mr-auto">
            <div className="tnum text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              COGS {fmt(totals.cogs)} · Margin {fmt(totals.netMargin)}
            </div>
            <div className="tnum display text-lg font-bold text-slate-900">
              {fmt(totals.grandTotal)}
            </div>
          </div>

          <Button
            onClick={async () => {
              await flush();
              setPreviewOpen(true);
            }}
            disabled={totalLines === 0}
          >
            <FileText size={15} /> Preview
          </Button>

          {quote.status === "DRAFT" && !readOnly && (
            <Button
              variant="primary"
              className="rounded-full px-5"
              disabled={lifecyclePending || totalLines === 0}
              onClick={() => runLifecycle(() => sendQuoteAction(quote.id), "Sent and locked")}
            >
              {lifecyclePending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Send size={15} />
              )}
              Mark as sent
            </Button>
          )}

          {quote.status === "SENT" && (
            <>
              <Button
                variant="secondary"
                disabled={lifecyclePending}
                onClick={() =>
                  runLifecycle(
                    () => setQuoteStatusAction(quote.id, "REJECTED"),
                    "Recorded as lost",
                  )
                }
              >
                <CircleSlash size={15} /> Lost
              </Button>
              <Button
                variant="primary"
                className="rounded-full px-5"
                disabled={lifecyclePending}
                onClick={() =>
                  runLifecycle(() => setQuoteStatusAction(quote.id, "ACCEPTED"), "Won — nice one")
                }
              >
                <Trophy size={15} /> Client accepted
              </Button>
            </>
          )}

          {(quote.status === "ACCEPTED" || quote.status === "REJECTED") && (
            <Button
              disabled={lifecyclePending}
              onClick={() =>
                runLifecycle(() => createRevisionAction(quote.id), "New revision started")
              }
            >
              <Plus size={15} /> New revision
            </Button>
          )}
        </div>
      </div>

      <QuotePreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        quote={{
          qno: quote.qno,
          revisionLabel: revision.label,
          revisionCount: quote.revisions.length,
          clientName: quote.client?.name ?? "",
          clientPhone: quote.client?.phone ?? "",
          clientAddress: quote.client?.address ?? "",
          site: quote.site,
          projectType: quote.projectType,
          issuedOn: quote.issuedOn,
          validUntil: revision.validUntil,
        }}
        settings={settings}
        draft={draft}
        totals={totals}
        pdfHref={pdfHref}
      />
    </>
  );
}

// ── pieces ─────────────────────────────────────────────────────────────────

function SaveIndicator({ status, readOnly }: { status: SaveStatus; readOnly: boolean }) {
  if (readOnly) {
    return (
      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
        <Lock size={12} /> Locked
      </span>
    );
  }
  const map: Record<SaveStatus, { icon: React.ReactNode; text: string; cls: string }> = {
    saved: { icon: <Cloud size={12} />, text: "Saved", cls: "text-slate-400" },
    dirty: { icon: <Cloud size={12} />, text: "Unsaved changes", cls: "text-slate-400" },
    saving: {
      icon: <Loader2 size={12} className="animate-spin" />,
      text: "Saving…",
      cls: "text-slate-500",
    },
    error: { icon: <CloudOff size={12} />, text: "Not saved — retrying", cls: "text-red-600" },
  };
  const s = map[status];
  return (
    <span className={cx("flex items-center gap-1.5 text-[11px] font-semibold", s.cls)}>
      {s.icon} {s.text}
    </span>
  );
}

function RevisionStrip({ quote, currentId }: { quote: QuoteDTO; currentId: string }) {
  return (
    <div className="mb-3">
      <SectionHead
        title="Revision history"
        right={
          <span className="flex items-center gap-1 whitespace-nowrap text-[10px] text-slate-400">
            <History size={11} /> older revisions open read-only
          </span>
        }
      />
      <HScroll className="-mx-4 px-4" label="Revision history">
        <div className="flex w-max gap-2 pb-1">
          {[...quote.revisions].reverse().map((r) => (
            <Link
              key={r.id}
              href={`/quotes/${quote.id}?revision=${r.id}`}
              className={cx(
                "flex flex-col items-start whitespace-nowrap rounded-lg border px-3 py-1.5 text-left transition-colors",
                r.id === currentId
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:border-slate-500",
              )}
            >
              <span className="flex items-center gap-1 text-sm font-semibold">
                Rev {r.label}
                {r.locked && <Lock size={10} />}
              </span>
              <span
                className={cx(
                  "tnum text-[11px]",
                  r.id === currentId ? "text-slate-300" : "text-slate-500",
                )}
              >
                {fmt(r.grandTotal)}
                {r.sentAt
                  ? ` · sent ${new Date(r.sentAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}`
                  : " · draft"}
              </span>
            </Link>
          ))}
        </div>
      </HScroll>
    </div>
  );
}

/** Client, site and dates. Saves on blur rather than per keystroke. */
function QuoteMetaCard({
  quote,
  clients,
  onSaved,
}: {
  quote: QuoteDTO;
  clients: ClientWithStatsDTO[];
  onSaved: () => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(!quote.client);
  const [pending, start] = useTransition();
  const [newClientName, setNewClientName] = useState("");

  const commit = (patch: Parameters<typeof updateQuoteMetaAction>[0]) =>
    start(async () => {
      const res = await updateQuoteMetaAction(patch);
      if (res.ok) onSaved();
      else toast.error(res.error);
    });

  return (
    <div className="mb-3">
      <SectionHead
        index="01"
        title="Client & job"
        right={
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="whitespace-nowrap text-[11px] font-semibold text-slate-500 underline decoration-dotted hover:text-slate-800"
          >
            {open ? "Collapse" : "Edit"}
          </button>
        }
      />

      {open ? (
        <Card className="p-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="col-span-2">
              <label className={labelCls} htmlFor="client">
                Client
              </label>
              <select
                id="client"
                value={quote.client?.id ?? ""}
                disabled={pending}
                onChange={(e) => commit({ id: quote.id, clientId: e.target.value || null })}
                className={inputCls}
              >
                <option value="">— none selected —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.phone ? ` · ${c.phone}` : ""}
                  </option>
                ))}
              </select>
              {!quote.client && (
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="…or type a new client name"
                    className={inputCls}
                  />
                  <Button
                    size="sm"
                    disabled={!newClientName.trim() || pending}
                    onClick={() =>
                      start(async () => {
                        const created = await findOrCreateClientAction(newClientName.trim());
                        if (!created.ok) {
                          toast.error(created.error);
                          return;
                        }
                        const res = await updateQuoteMetaAction({
                          id: quote.id,
                          clientId: created.data.id,
                        });
                        if (res.ok) {
                          setNewClientName("");
                          onSaved();
                        } else toast.error(res.error);
                      })
                    }
                  >
                    Add
                  </Button>
                </div>
              )}
            </div>

            <div>
              <label className={labelCls} htmlFor="projectType">
                Project type
              </label>
              <select
                id="projectType"
                defaultValue={quote.projectType}
                disabled={pending}
                onChange={(e) => commit({ id: quote.id, projectType: e.target.value })}
                className={inputCls}
              >
                {PROJECT_TYPES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls} htmlFor="issuedOn">
                Date
              </label>
              <input
                id="issuedOn"
                type="date"
                defaultValue={quote.issuedOn.slice(0, 10)}
                disabled={pending}
                onChange={(e) =>
                  e.target.value && commit({ id: quote.id, issuedOn: e.target.value })
                }
                className={inputCls}
              />
            </div>

            <div className="col-span-2 sm:col-span-4">
              <label className={labelCls} htmlFor="site">
                Site / project
              </label>
              <input
                id="site"
                defaultValue={quote.site}
                disabled={pending}
                onBlur={(e) => {
                  if (e.target.value !== quote.site) commit({ id: quote.id, site: e.target.value });
                }}
                placeholder="e.g. Villa 12 — 6 bathroom vanities"
                className={inputCls}
              />
            </div>
          </div>
        </Card>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full rounded-2xl bg-white px-3 py-2.5 text-left text-sm text-slate-700 shadow-sm ring-1 ring-slate-900/5"
        >
          <b className="text-slate-900">{quote.client?.name ?? "No client yet"}</b>
          {quote.client?.phone && <span className="text-slate-400"> · {quote.client.phone}</span>}
          {quote.site && <span className="text-slate-400"> · {quote.site}</span>}
        </button>
      )}
    </div>
  );
}
