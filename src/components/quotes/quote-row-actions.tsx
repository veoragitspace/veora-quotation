"use client";

import { Copy, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useToast } from "@/components/toast";
import { ConfirmDelete } from "@/components/ui";
import { archiveQuoteAction, duplicateQuoteAction } from "@/server/actions/quotes";

export function QuoteRowActions({ quoteId }: { quoteId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();

  return (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        title="Duplicate into a new quotation"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await duplicateQuoteAction(quoteId);
            if (res.ok) {
              toast.success("Duplicated — opening the copy");
              router.push(`/quotes/${res.data.id}`);
            } else {
              toast.error(res.error);
            }
          })
        }
        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-accent disabled:opacity-40"
      >
        {pending ? <Loader2 size={15} className="animate-spin" /> : <Copy size={15} />}
      </button>
      <ConfirmDelete
        label="Archive this quotation"
        onConfirm={() =>
          start(async () => {
            const res = await archiveQuoteAction(quoteId);
            if (res.ok) {
              toast.success("Archived");
              router.refresh();
            } else {
              toast.error(res.error);
            }
          })
        }
      />
    </div>
  );
}
