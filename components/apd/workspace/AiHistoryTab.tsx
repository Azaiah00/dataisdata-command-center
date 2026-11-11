"use client";

import { useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import { Card, EmptyNote, ToneBadge } from "../ui";
import type { WorkspaceCtx } from "./context";
import { AI_RUN_LABELS } from "@/lib/apd/ai";
import { fmtDate } from "@/lib/apd/data";
import type { Tone } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

const TONE: Record<string, Tone> = { "Needs review": "amber", Accepted: "green", "Partly accepted": "teal", Rejected: "gray" };

/** Audit trail: every AI draft, what model wrote it, and who reviewed it. */
export function AiHistoryTab({ ctx }: { ctx: WorkspaceCtx }) {
  const [open, setOpen] = useState<string | null>(null);
  const runs = ctx.b.aiRuns;
  return (
    <Card title="AI history" subtitle="Every AI draft on this project and who reviewed it. AI output is never used without a person accepting it.">
      {runs.length === 0 ? (
        <EmptyNote>No AI drafts yet.</EmptyNote>
      ) : (
        <ul className="divide-y divide-border">
          {runs.map((r) => (
            <li key={r.id} className="py-2">
              <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <Sparkles className="h-4 w-4 shrink-0 text-violet-600" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-[#1e2c40]">{AI_RUN_LABELS[r.feature] || r.feature}</span>
                  <span className="text-xs text-muted-foreground">
                    {fmtDate(r.created_at, "MMM d, h:mm a")} · {r.created_by || "—"} · {r.model || "—"}
                    {r.reviewed_by ? ` · reviewed by ${r.reviewed_by}` : ""}
                  </span>
                </span>
                <ToneBadge tone={TONE[r.status] || "gray"}>{r.status}</ToneBadge>
                <ChevronDown className={cn("h-4 w-4 transition-transform", open === r.id && "rotate-180")} />
              </button>
              {open === r.id && (
                <div className="mt-2 grid gap-2 rounded-2xl bg-muted/50 p-3 text-xs">
                  {r.input_summary && <p className="font-semibold">{r.input_summary}</p>}
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono">{JSON.stringify(r.output, null, 2)}</pre>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
