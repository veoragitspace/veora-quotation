"use client";

import { ChevronRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { fmt } from "@/lib/money";
import { inputCls } from "@/components/styles";
import type { CatalogItemDTO, SectionDTO } from "@/server/dto";

/**
 * The item picker.
 *
 * Sections suggested for the current project type are pinned to the top and
 * starred, so building a kitchen does not mean scrolling past CNC and transport
 * to reach carcass and shutters.
 */
export function QuickAdd({
  sections,
  suggested,
  selectedSectionId,
  onSelectSection,
  onAdd,
  unitName,
  disabled,
}: {
  sections: SectionDTO[];
  suggested: readonly string[];
  selectedSectionId: string | null;
  onSelectSection: (id: string) => void;
  onAdd: (section: SectionDTO, item: CatalogItemDTO) => void;
  unitName: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");

  const ordered = useMemo(() => {
    if (suggested.length === 0) return sections;
    const pinned = suggested
      .map((n) => sections.find((s) => s.num === n))
      .filter((s): s is SectionDTO => Boolean(s));
    const rest = sections.filter((s) => !suggested.includes(s.num));
    return [...pinned, ...rest];
  }, [sections, suggested]);

  const activeId =
    selectedSectionId && sections.some((s) => s.id === selectedSectionId)
      ? selectedSectionId
      : (ordered[0]?.id ?? "");

  const section = sections.find((s) => s.id === activeId) ?? ordered[0];

  const results = useMemo(() => {
    if (!section) return [];
    const q = query.trim().toLowerCase();
    if (!q) return section.items.slice(0, 40);
    return section.items
      .filter((it) => `${it.name} ${it.attrsText}`.toLowerCase().includes(q))
      .slice(0, 40);
  }, [section, query]);

  if (!section) return null;

  return (
    <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
      <div className="mb-2 text-[10px] text-slate-400">
        Pick a section, search, then tap an item to add it to{" "}
        <span className="font-semibold text-slate-600">{unitName}</span>
        {suggested.length > 0 ? " · ★ sections are the ones this job usually needs" : ""}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          value={activeId}
          onChange={(e) => {
            onSelectSection(e.target.value);
            setQuery("");
          }}
          aria-label="Rate section"
          className={`${inputCls} sm:w-72`}
        >
          {ordered.map((s) => (
            <option key={s.id} value={s.id}>
              {suggested.includes(s.num) ? "★ " : ""}
              {s.num} · {s.name}
            </option>
          ))}
        </select>

        <div className="relative flex-1">
          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items in this section…"
            aria-label="Search items"
            className={`${inputCls} pl-8`}
          />
        </div>
      </div>

      <div className="mt-2 max-h-52 space-y-1 overflow-y-auto pr-1">
        {results.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onAdd(section, item)}
            className="flex w-full items-center gap-2 rounded-lg border border-transparent bg-slate-50 px-2.5 py-2 text-left text-sm transition-colors hover:border-accent hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronRight size={14} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="font-medium text-slate-900">{item.name}</span>
              {item.attrsText && <span className="text-slate-500"> — {item.attrsText}</span>}
            </span>
            <span className="tnum shrink-0 text-xs font-semibold text-slate-700">
              {fmt(item.rate)}/{item.unit}
            </span>
          </button>
        ))}

        {results.length === 0 && (
          <p className="px-2 py-3 text-xs text-slate-500">
            {query
              ? `Nothing in ${section.name} matches “${query}”.`
              : `${section.name} has no items yet — add some in Rates.`}
          </p>
        )}
      </div>
    </div>
  );
}
