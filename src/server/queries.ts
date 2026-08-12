import "server-only";
import { cache } from "react";
import { DEFAULT_TERMS } from "@/lib/project-types";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import {
  dec,
  toQuoteDTO,
  toRevisionDTO,
  toSectionDTO,
  type ClientDTO,
  type ExpenseDTO,
  type OverheadSummary,
  type QuoteDTO,
  type QuoteWithRevisionDTO,
  type SectionDTO,
  type SettingsDTO,
} from "./dto";

/**
 * Every read the app performs. Kept apart from actions so it is obvious at a
 * glance what touches the database and in what shape.
 *
 * The `cache()` wrappers deduplicate within a single request — the nav bar, the
 * page and a child component can all ask for settings and only one query runs.
 */

// ── include shapes, shared so reads and DTOs cannot drift apart ────────────

const sectionInclude = {
  columns: { orderBy: { sortOrder: "asc" } },
  items: {
    where: { archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      attrs: true,
      extras: { orderBy: { sortOrder: "asc" } },
    },
  },
} satisfies Prisma.SectionInclude;

const revisionInclude = {
  units: {
    orderBy: { sortOrder: "asc" },
    include: { lines: { orderBy: { sortOrder: "asc" } } },
  },
} satisfies Prisma.QuoteRevisionInclude;

const quoteInclude = {
  client: true,
  revisions: {
    orderBy: { version: "desc" },
    select: {
      id: true,
      version: true,
      lockedAt: true,
      sentAt: true,
      createdAt: true,
      grandTotal: true,
      netMargin: true,
    },
  },
} satisfies Prisma.QuoteInclude;

// ── settings ───────────────────────────────────────────────────────────────

/**
 * Settings always exist: the row is created on demand rather than assumed, so a
 * database that was migrated but never seeded still works.
 */
export const getSettings = cache(async (): Promise<SettingsDTO> => {
  const row =
    (await db.companySettings.findUnique({ where: { id: "singleton" } })) ??
    (await db.companySettings.create({
      data: { id: "singleton", defaultTerms: DEFAULT_TERMS },
    }));

  return {
    companyName: row.companyName,
    addressLine: row.addressLine,
    city: row.city,
    phone: row.phone,
    email: row.email,
    gstin: row.gstin,
    website: row.website,
    logoDataUrl: row.logoDataUrl,
    quotePrefix: row.quotePrefix,
    defaultMargin: dec(row.defaultMargin),
    defaultGstPct: dec(row.defaultGstPct),
    defaultValidity: row.defaultValidity,
    defaultTerms: row.defaultTerms || DEFAULT_TERMS,
    overheadDivisor: dec(row.overheadDivisor) || 30,
    overheadLabel: row.overheadLabel || "Workshop & project management",
  };
});

// ── rate master ────────────────────────────────────────────────────────────

export const getSections = cache(async (): Promise<SectionDTO[]> => {
  const rows = await db.section.findMany({
    where: { archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { num: "asc" }],
    include: sectionInclude,
  });
  return rows.map(toSectionDTO);
});

export interface RateChangeDTO {
  id: string;
  itemName: string;
  sectionName: string;
  oldRate: number;
  newRate: number;
  changedAt: string;
}

export async function getRecentRateChanges(limit = 25): Promise<RateChangeDTO[]> {
  const rows = await db.rateHistory.findMany({
    orderBy: { changedAt: "desc" },
    take: limit,
    include: { item: { include: { section: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    itemName: r.item.name,
    sectionName: `${r.item.section.num} ${r.item.section.name}`,
    oldRate: dec(r.oldRate),
    newRate: dec(r.newRate),
    changedAt: r.changedAt.toISOString(),
  }));
}

// ── overheads ──────────────────────────────────────────────────────────────

export const getOverheads = cache(async (): Promise<OverheadSummary> => {
  const [rows, settings] = await Promise.all([
    db.overheadExpense.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    getSettings(),
  ]);

  const expenses: ExpenseDTO[] = rows.map((e) => ({
    id: e.id,
    name: e.name,
    amount: dec(e.amount),
    sortOrder: e.sortOrder,
  }));

  const monthlyTotal = expenses.reduce((a, e) => a + e.amount, 0);
  const divisor = settings.overheadDivisor || 30;

  return {
    expenses,
    monthlyTotal,
    divisor,
    perDay: monthlyTotal / divisor,
  };
});

// ── clients ────────────────────────────────────────────────────────────────

export interface ClientWithStatsDTO extends ClientDTO {
  quoteCount: number;
  wonValue: number;
  lastQuoteAt: string | null;
}

export async function getClients(search?: string): Promise<ClientWithStatsDTO[]> {
  const term = search?.trim();
  const rows = await db.client.findMany({
    where: {
      archivedAt: null,
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" as const } },
              { phone: { contains: term, mode: "insensitive" as const } },
              { email: { contains: term, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    include: {
      quotes: {
        where: { archivedAt: null },
        select: {
          status: true,
          updatedAt: true,
          revisions: { select: { grandTotal: true, version: true }, orderBy: { version: "desc" }, take: 1 },
        },
      },
    },
  });

  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    address: c.address,
    notes: c.notes,
    quoteCount: c.quotes.length,
    wonValue: c.quotes
      .filter((q) => q.status === "ACCEPTED")
      .reduce((a, q) => a + dec(q.revisions[0]?.grandTotal), 0),
    lastQuoteAt:
      c.quotes.length > 0
        ? c.quotes
            .map((q) => q.updatedAt)
            .sort((a, b) => b.getTime() - a.getTime())[0]
            .toISOString()
        : null,
  }));
}

export async function getClient(id: string): Promise<ClientDTO | null> {
  const c = await db.client.findFirst({ where: { id, archivedAt: null } });
  if (!c) return null;
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    address: c.address,
    notes: c.notes,
  };
}

// ── quotes ─────────────────────────────────────────────────────────────────

export interface QuoteListItemDTO {
  id: string;
  qno: string | null;
  status: QuoteDTO["status"];
  projectType: string;
  site: string;
  clientName: string;
  issuedOn: string;
  updatedAt: string;
  revisionLabel: string;
  revisionCount: number;
  unitCount: number;
  grandTotal: number;
  netMargin: number;
}

export async function getQuotes(search?: string): Promise<QuoteListItemDTO[]> {
  const term = search?.trim();
  const rows = await db.quote.findMany({
    where: {
      archivedAt: null,
      ...(term
        ? {
            OR: [
              { qno: { contains: term, mode: "insensitive" as const } },
              { site: { contains: term, mode: "insensitive" as const } },
              { projectType: { contains: term, mode: "insensitive" as const } },
              { client: { name: { contains: term, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    },
    orderBy: [{ issuedOn: "desc" }, { createdAt: "desc" }],
    include: {
      client: { select: { name: true } },
      revisions: {
        orderBy: { version: "desc" },
        select: {
          id: true,
          version: true,
          grandTotal: true,
          netMargin: true,
          _count: { select: { units: true } },
        },
      },
    },
  });

  return rows.map((q) => {
    // The current revision if it is still set, else the highest — a quote whose
    // current revision pointer is somehow null must still list sensibly.
    const current = q.revisions.find((r) => r.id === q.currentRevisionId) ?? q.revisions[0];
    return {
      id: q.id,
      qno: q.qno,
      status: q.status,
      projectType: q.projectType,
      site: q.site,
      clientName: q.client?.name ?? "—",
      issuedOn: q.issuedOn.toISOString(),
      updatedAt: q.updatedAt.toISOString(),
      revisionLabel: current ? String.fromCharCode(64 + Math.min(current.version, 26)) : "A",
      revisionCount: q.revisions.length,
      unitCount: current?._count.units ?? 0,
      grandTotal: dec(current?.grandTotal),
      netMargin: dec(current?.netMargin),
    };
  });
}

/**
 * A quote with one revision fully loaded. Pass a revisionId to open an older
 * revision read-only; omit it for the current one.
 */
export async function getQuoteWithRevision(
  quoteId: string,
  revisionId?: string,
): Promise<QuoteWithRevisionDTO | null> {
  const quote = await db.quote.findFirst({
    where: { id: quoteId, archivedAt: null },
    include: quoteInclude,
  });
  if (!quote) return null;

  const targetId = revisionId ?? quote.currentRevisionId ?? quote.revisions[0]?.id;
  if (!targetId) return null;

  const revision = await db.quoteRevision.findFirst({
    where: { id: targetId, quoteId },
    include: revisionInclude,
  });
  if (!revision) return null;

  return { quote: toQuoteDTO(quote), revision: toRevisionDTO(revision) };
}

// ── dashboard ──────────────────────────────────────────────────────────────

export interface DashboardData {
  pipelineValue: number;
  pipelineCount: number;
  wonValue: number;
  wonCount: number;
  lostCount: number;
  winRatePct: number;
  avgMarginPct: number;
  draftCount: number;
  /** Sent, not yet decided, and older than the follow-up threshold. */
  needsFollowUp: {
    id: string;
    qno: string | null;
    clientName: string;
    grandTotal: number;
    daysSinceSent: number;
  }[];
  byProjectType: {
    type: string;
    count: number;
    value: number;
    marginPct: number;
  }[];
  recentQuotes: QuoteListItemDTO[];
}

const FOLLOW_UP_DAYS = 14;

export async function getDashboard(): Promise<DashboardData> {
  const quotes = await db.quote.findMany({
    where: { archivedAt: null },
    include: {
      client: { select: { name: true } },
      revisions: {
        orderBy: { version: "desc" },
        take: 1,
        select: { grandTotal: true, netMargin: true, cogs: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const withTotals = quotes.map((q) => ({
    ...q,
    total: dec(q.revisions[0]?.grandTotal),
    margin: dec(q.revisions[0]?.netMargin),
    cogs: dec(q.revisions[0]?.cogs),
  }));

  const sent = withTotals.filter((q) => q.status === "SENT");
  const won = withTotals.filter((q) => q.status === "ACCEPTED");
  const lost = withTotals.filter((q) => q.status === "REJECTED");
  const drafts = withTotals.filter((q) => q.status === "DRAFT");

  const decided = won.length + lost.length;

  // Margin is measured on won work only. Averaging in quotes that never closed
  // would describe your quoting habits, not your business.
  const wonRevenue = won.reduce((a, q) => a + q.total, 0);
  const wonMargin = won.reduce((a, q) => a + q.margin, 0);

  const now = Date.now();
  const needsFollowUp = sent
    .filter((q) => q.sentAt !== null)
    .map((q) => ({
      id: q.id,
      qno: q.qno,
      clientName: q.client?.name ?? "—",
      grandTotal: q.total,
      daysSinceSent: Math.floor((now - q.sentAt!.getTime()) / 86_400_000),
    }))
    .filter((q) => q.daysSinceSent >= FOLLOW_UP_DAYS)
    .sort((a, b) => b.daysSinceSent - a.daysSinceSent);

  const typeMap = new Map<string, { count: number; value: number; margin: number }>();
  for (const q of withTotals) {
    const e = typeMap.get(q.projectType) ?? { count: 0, value: 0, margin: 0 };
    e.count += 1;
    e.value += q.total;
    e.margin += q.margin;
    typeMap.set(q.projectType, e);
  }

  return {
    pipelineValue: sent.reduce((a, q) => a + q.total, 0),
    pipelineCount: sent.length,
    wonValue: wonRevenue,
    wonCount: won.length,
    lostCount: lost.length,
    winRatePct: decided > 0 ? (won.length / decided) * 100 : 0,
    avgMarginPct: wonRevenue > 0 ? (wonMargin / wonRevenue) * 100 : 0,
    draftCount: drafts.length,
    needsFollowUp: needsFollowUp.slice(0, 6),
    byProjectType: [...typeMap.entries()]
      .map(([type, v]) => ({
        type,
        count: v.count,
        value: v.value,
        marginPct: v.value > 0 ? (v.margin / v.value) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value),
    recentQuotes: withTotals.slice(0, 6).map((q) => ({
      id: q.id,
      qno: q.qno,
      status: q.status,
      projectType: q.projectType,
      site: q.site,
      clientName: q.client?.name ?? "—",
      issuedOn: q.issuedOn.toISOString(),
      updatedAt: q.updatedAt.toISOString(),
      revisionLabel: "",
      revisionCount: 0,
      unitCount: 0,
      grandTotal: q.total,
      netMargin: q.margin,
    })),
  };
}
