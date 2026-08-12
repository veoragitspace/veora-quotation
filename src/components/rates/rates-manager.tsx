"use client";

import { ChevronDown, History, Plus, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { HScroll } from "@/components/hscroll";
import { useToast } from "@/components/toast";
import { Button, Card, ConfirmDelete, DebouncedInput } from "@/components/ui";
import { cx, inputCls, labelCls } from "@/components/styles";
import { fmt, num } from "@/lib/money";
import { UNITS } from "@/lib/units";
import {
  addColumnAction,
  addExtraAction,
  archiveItemAction,
  archiveSectionAction,
  createItemAction,
  createSectionAction,
  deleteColumnAction,
  deleteExtraAction,
  setItemAttrAction,
  updateExtraAction,
  updateItemAction,
  updateSectionAction,
} from "@/server/actions/catalog";
import type { CatalogItemDTO, SectionDTO } from "@/server/dto";
import type { RateChangeDTO } from "@/server/queries";

/**
 * The rate master.
 *
 * This is the single most valuable thing in the app: every quotation is only as
 * honest as these numbers. Edits commit on a short debounce so there is no Save
 * button to forget, and every cost change is written to the history strip at
 * the bottom so a margin swing months later is explainable.
 */
export function RatesManager({
  sections,
  recentChanges,
}: {
  sections: SectionDTO[];
  recentChanges: RateChangeDTO[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();

  const [activeSectionId, setActiveSectionId] = useState(sections[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const section = sections.find((s) => s.id === activeSectionId) ?? sections[0];

  const run = <T,>(fn: () => Promise<{ ok: boolean; error?: string; data?: T }>, done?: string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (done) toast.success(done);
        router.refresh();
      } else {
        toast.error(res.error ?? "That did not work.");
      }
    });

  const visibleItems = useMemo(() => {
    if (!section) return [];
    const q = search.trim().toLowerCase();
    if (!q) return section.items;
    return section.items.filter((it) => `${it.name} ${it.attrsText}`.toLowerCase().includes(q));
  }, [section, search]);

  if (!section) {
    return (
      <Card className="p-8 text-center text-sm text-slate-500">
        No rate sections yet.
        <div className="mt-3">
          <Button variant="primary" onClick={() => run(createSectionAction, "Section added")}>
            <Plus size={15} /> Add a section
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <>
      <p className="mb-3 max-w-2xl text-xs leading-relaxed text-slate-500">
        Your cost library — what things cost <em>you</em>, before any markup. Tap a row to edit;
        changes save on their own. The starting figures are realistic but they are not yours:
        replace them with your real purchase costs and every quotation downstream becomes true.
      </p>

      {/* section tabs */}
      <HScroll className="-mx-4 px-4" label="Rate sections">
        <div className="flex w-max gap-2 pb-1">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setActiveSectionId(s.id);
                setSearch("");
                setExpandedId(null);
              }}
              className={cx(
                "flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                s.id === section.id
                  ? "border-accent bg-accent text-white"
                  : "border-slate-300 bg-white text-slate-600 hover:border-accent",
              )}
            >
              <span
                className={cx(
                  "tnum text-[10px] font-bold",
                  s.id === section.id ? "text-red-200" : "text-accent",
                )}
              >
                {s.num}
              </span>
              {s.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => run(createSectionAction, "Section added")}
            className="flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-slate-400 px-3 py-1.5 text-sm text-slate-500 transition-colors hover:border-accent hover:text-accent"
          >
            <Plus size={14} /> Section
          </button>
        </div>
      </HScroll>

      {/* section header */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="display mr-auto flex items-baseline gap-2 text-lg font-semibold text-slate-900">
          <span className="tnum text-sm font-bold text-accent">{section.num}</span>
          {section.custom ? (
            <DebouncedInput
              value={section.name}
              onCommit={(name) => run(() => updateSectionAction({ id: section.id, name }))}
              className="rounded border-b border-dashed border-slate-300 bg-transparent px-1 text-lg font-semibold focus:outline-none"
            />
          ) : (
            section.name
          )}
          <span className="text-xs font-normal text-slate-400">
            {section.items.length} item{section.items.length === 1 ? "" : "s"}
          </span>
        </h2>

        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search this section"
            aria-label="Search items"
            className={`${inputCls} w-40 pl-8 sm:w-56`}
          />
        </div>

        <Button
          variant="primary"
          className="rounded-full"
          onClick={() =>
            run(async () => {
              const res = await createItemAction(section.id);
              if (res.ok) setExpandedId(res.data.id);
              return res;
            }, "Item added")
          }
        >
          <Plus size={15} /> Add item
        </Button>

        {section.custom && (
          <ConfirmDelete
            label="Archive this section"
            onConfirm={() =>
              run(() => archiveSectionAction(section.id), "Section archived")
            }
          />
        )}
      </div>

      {/* items */}
      <Card className="overflow-hidden">
        {visibleItems.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            section={section}
            expanded={expandedId === item.id}
            onToggle={() => setExpandedId(expandedId === item.id ? null : item.id)}
            run={run}
          />
        ))}

        {visibleItems.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">
            {search
              ? `Nothing in ${section.name} matches “${search}”.`
              : "No items yet — use Add item."}
          </p>
        )}
      </Card>

      {/* rate history */}
      {recentChanges.length > 0 && (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800"
          >
            <History size={12} />
            Recent cost changes ({recentChanges.length})
            <ChevronDown
              size={12}
              className={cx("transition-transform", showHistory ? "" : "-rotate-90")}
            />
          </button>

          {showHistory && (
            <Card className="mt-2 divide-y divide-slate-100">
              {recentChanges.map((c) => {
                const up = c.newRate > c.oldRate;
                const pct =
                  c.oldRate > 0 ? ((c.newRate - c.oldRate) / c.oldRate) * 100 : 0;
                return (
                  <div key={c.id} className="flex items-center gap-3 px-3 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-800">{c.itemName}</div>
                      <div className="truncate text-[10px] text-slate-400">{c.sectionName}</div>
                    </div>
                    <div className="tnum shrink-0 text-slate-400 line-through">
                      {fmt(c.oldRate)}
                    </div>
                    <div
                      className="tnum shrink-0 font-semibold"
                      style={{ color: up ? "#dc2626" : "#047857" }}
                    >
                      {fmt(c.newRate)}
                      {c.oldRate > 0 && (
                        <span className="ml-1 text-[10px]">
                          {up ? "+" : ""}
                          {pct.toFixed(0)}%
                        </span>
                      )}
                    </div>
                    <div className="shrink-0 text-[10px] text-slate-400">
                      {new Date(c.changedAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}
    </>
  );
}

type Runner = <T>(
  fn: () => Promise<{ ok: boolean; error?: string; data?: T }>,
  done?: string,
) => void;

function ItemRow({
  item,
  section,
  expanded,
  onToggle,
  run,
}: {
  item: CatalogItemDTO;
  section: SectionDTO;
  expanded: boolean;
  onToggle: () => void;
  run: Runner;
}) {
  return (
    <div className="border-b border-slate-100 last:border-0">
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        className={cx(
          "flex cursor-pointer items-center gap-2 px-3 py-2.5 transition-colors hover:bg-slate-50",
          expanded && "bg-red-50/60",
        )}
      >
        <ChevronDown
          size={14}
          className={cx("shrink-0 text-slate-400 transition-transform", expanded ? "" : "-rotate-90")}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-slate-900">{item.name}</div>
          {item.attrsText && (
            <div className="truncate text-xs text-slate-500">{item.attrsText}</div>
          )}
        </div>
        <div className="shrink-0 text-right">
          <div className="tnum text-sm font-bold text-slate-900">{fmt(item.rate)}</div>
          <div className="text-[10px] text-slate-400">per {item.unit}</div>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-red-100 bg-red-50/40 px-3 py-3">
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-[160px] flex-1">
              <label className={labelCls}>Item name</label>
              <DebouncedInput
                value={item.name}
                onCommit={(name) => run(() => updateItemAction({ id: item.id, name }))}
                className={`${inputCls} font-medium`}
              />
            </div>
            <div className="w-28">
              <label className={labelCls}>Your cost (₹)</label>
              <DebouncedInput
                value={item.rate}
                type="number"
                inputMode="decimal"
                step="any"
                onCommit={(rate) =>
                  run(() => updateItemAction({ id: item.id, rate: num(rate) }))
                }
                className={`${inputCls} tnum text-right font-semibold`}
              />
            </div>
            <div className="w-24">
              <label className={labelCls}>Unit</label>
              <select
                value={item.unit}
                onChange={(e) => run(() => updateItemAction({ id: item.id, unit: e.target.value }))}
                className={inputCls}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {section.columns.length > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {section.columns.map((col) => (
                <div key={col.id}>
                  <label className={labelCls}>
                    {col.label}
                    <button
                      type="button"
                      onClick={() =>
                        run(() => deleteColumnAction(col.id), `"${col.label}" removed`)
                      }
                      title={`Remove "${col.label}" from every item in this section`}
                      className="ml-1 align-middle text-slate-300 hover:text-red-500"
                    >
                      <X size={10} />
                    </button>
                  </label>
                  <DebouncedInput
                    value={item.attrs.find((a) => a.columnId === col.id)?.value ?? ""}
                    onCommit={(value) =>
                      run(() => setItemAttrAction({ itemId: item.id, columnId: col.id, value }))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {item.extras.length > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {item.extras.map((extra) => (
                <div key={extra.id}>
                  <label className={labelCls}>
                    {extra.label}{" "}
                    <span className="normal-case text-slate-300">(only this item)</span>
                    <button
                      type="button"
                      onClick={() => run(() => deleteExtraAction(extra.id))}
                      className="ml-1 align-middle text-slate-300 hover:text-red-500"
                    >
                      <X size={10} />
                    </button>
                  </label>
                  <DebouncedInput
                    value={extra.value}
                    onCommit={(value) => run(() => updateExtraAction({ id: extra.id, value }))}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <AddDetail
              onAdd={(label, value, scope) =>
                scope === "all"
                  ? run(
                      () =>
                        addColumnAction({
                          sectionId: section.id,
                          label,
                          itemId: item.id,
                          value,
                        }),
                      `"${label}" added to every item in ${section.name}`,
                    )
                  : run(
                      () => addExtraAction({ itemId: item.id, label, value }),
                      "Detail added to this item only",
                    )
              }
            />
            <ConfirmDelete
              label="Archive this item"
              onConfirm={() => run(() => archiveItemAction(item.id), "Item archived")}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * "Colour: Walnut" — is that true of this laminate only, or of every laminate?
 * Making the user answer that explicitly is what keeps the section columns from
 * silting up with one-off attributes.
 */
function AddDetail({
  onAdd,
}: {
  onAdd: (label: string, value: string, scope: "one" | "all") => void;
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");

  const submit = (scope: "one" | "all") => {
    if (!label.trim()) return;
    onAdd(label.trim(), value, scope);
    setLabel("");
    setValue("");
    setOpen(false);
  };

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)} className="border-dashed">
        <Plus size={13} /> Add detail
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-red-200 bg-white p-2">
      <div>
        <label className={labelCls}>Detail</label>
        <input
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Colour"
          className={`${inputCls} w-28`}
        />
      </div>
      <div>
        <label className={labelCls}>Value</label>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Walnut"
          className={`${inputCls} w-28`}
        />
      </div>
      <button
        type="button"
        onClick={() => submit("one")}
        disabled={!label.trim()}
        className="rounded-lg bg-slate-900 px-2.5 py-2 text-xs font-bold text-white disabled:opacity-40"
      >
        Only this item
      </button>
      <button
        type="button"
        onClick={() => submit("all")}
        disabled={!label.trim()}
        className="rounded-lg bg-accent px-2.5 py-2 text-xs font-bold text-white disabled:opacity-40"
      >
        All items (new column)
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="p-1.5 text-slate-400 hover:text-slate-700"
      >
        <X size={14} />
      </button>
    </div>
  );
}
