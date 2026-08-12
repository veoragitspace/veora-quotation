import { renderToBuffer } from "@react-pdf/renderer";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/server/auth";
import { getQuoteWithRevision, getSettings } from "@/server/queries";
import { QuotationPdf, type PdfMode } from "@/server/pdf/quotation-pdf";

/**
 * Streams a real PDF.
 *
 * Node runtime, never static: the document depends on the session and on
 * database state that changes with every save.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseMode(value: string | null): PdfMode {
  return value === "internal" || value === "summary" ? value : "client";
}

/** Safe for a Content-Disposition header and for a filesystem. */
function sanitiseFilename(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "quotation";
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  // This route is excluded from the middleware matcher because it streams a
  // file rather than a page, so it authenticates itself.
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { id } = await params;
  const mode = parseMode(request.nextUrl.searchParams.get("mode"));
  const revisionId = request.nextUrl.searchParams.get("revision") ?? undefined;

  const [data, settings] = await Promise.all([
    getQuoteWithRevision(id, revisionId),
    getSettings(),
  ]);

  if (!data) {
    return NextResponse.json({ error: "That quotation does not exist." }, { status: 404 });
  }

  const { quote, revision } = data;

  try {
    const buffer = await renderToBuffer(
      <QuotationPdf
        quote={quote}
        revision={revision}
        settings={settings}
        totals={revision.totals}
        mode={mode}
      />,
    );

    const suffix = mode === "client" ? "" : `-${mode}`;
    const revSuffix = quote.revisions.length > 1 ? `-Rev${revision.label}` : "";
    const filename = sanitiseFilename(
      `${quote.qno ?? "quotation"}${revSuffix}${suffix}-${quote.client?.name ?? ""}`,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
        "Content-Length": String(buffer.length),
        // A quotation's numbers change as it is edited; a cached copy would be
        // worse than a slow one.
        "Cache-Control": "no-store, must-revalidate",
      },
    });
  } catch (e) {
    console.error("[pdf]", e);
    return NextResponse.json({ error: "Could not generate the PDF." }, { status: 500 });
  }
}
