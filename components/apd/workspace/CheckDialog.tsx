"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, CircleDashed, Loader2, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToneBadge } from "../ui";
import { AiReviewDialog } from "../AiReviewDialog";
import type { WorkspaceCtx } from "./context";
import { useAi } from "./useAi";
import { addEvidence, addItems, log } from "./apply";
import { keywordCheck } from "@/lib/apd/ai";
import type { ApdDeliverable, Tone } from "@/lib/apd/types";

type CheckOut = { summary?: string; findings?: { rule_id: string; status: string; note?: string }[]; missing_info?: string[]; suggested_edits?: string[] };
const STATUS_TONE: Record<string, Tone> = { covered: "green", partial: "amber", missing: "red", not_applicable: "gray" };

/**
 * "Check against APD process": a plain keyword scan of the text against the editable APD checklist
 * (instant, no AI), plus an optional AI review. Nothing is saved unless the reviewer picks it.
 */
export function CheckDialog({ ctx, deliverable, open, onOpenChange }: { ctx: WorkspaceCtx; deliverable: ApdDeliverable; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [text, setText] = useState(() => [deliverable.description, deliverable.notes].filter(Boolean).join("\n\n"));
  const ai = useAi(ctx);
  const [result, setResult] = useState<{ out: CheckOut; runId: string | null } | null>(null);
  const apdType = ctx.b.project.apd_type;

  const scan = useMemo(() => keywordCheck(ctx.s, apdType, text), [ctx.s, apdType, text]);

  async function askAi() {
    if (text.trim().length < 40) return toast.error("Paste the deliverable text (or a good part of it) first.");
    const res = await ai.run<CheckOut>(
      "check_deliverable",
      {
        apd_type: apdType || "unknown",
        deliverable: { name: deliverable.name, checklist: deliverable.checklist.map((c) => c.text) },
        text,
        rules: scan.map((r) => ({ id: r.rule.id, title: r.rule.title, description: r.rule.description, citation: r.rule.citation || null, keyword_found: r.keywordFound })),
      },
      { summary: `Check "${deliverable.name}" against APD process`, targetType: "deliverable", targetId: deliverable.id }
    );
    if (res) setResult({ out: res.output, runId: res.runId });
  }

  const findings = result?.out.findings || [];
  const findingsTable = (
    <div className="grid gap-1.5">
      <p className="text-sm font-bold text-[#1e2c40]">Checklist review</p>
      {scan.map((r) => {
        const f = findings.find((x) => x.rule_id === r.rule.id);
        return (
          <div key={r.rule.id} className="flex items-start gap-2 rounded-xl p-2 text-sm ring-1 ring-border">
            <ToneBadge tone={STATUS_TONE[f?.status || ""] || "gray"}>{(f?.status || "—").replace("_", " ")}</ToneBadge>
            <span className="min-w-0">
              <span className="font-medium">{r.rule.title}</span>
              {f?.note && <span className="block text-xs text-muted-foreground">{f.note}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <Dialog open={open && !result} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Check “{deliverable.name}” against the APD process</DialogTitle>
            <DialogDescription>
              Paste the deliverable text. The quick scan just looks for keywords from the APD checklist (edit the checklist in APD Customization). The AI review judges whether each topic is actually covered. Don&apos;t paste patient information.
            </DialogDescription>
          </DialogHeader>
          <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the deliverable text here" />
          <div className="grid gap-1.5">
            <p className="text-sm font-bold text-[#1e2c40]">
              Quick keyword scan{" "}
              <span className="font-normal text-muted-foreground">
                ({scan.filter((r) => r.keywordFound).length}/{scan.length} topics mentioned — a hint, not a review)
              </span>
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {scan.map((r) => (
                <div key={r.rule.id} className="flex items-start gap-2 rounded-xl p-2 text-sm ring-1 ring-border" title={r.rule.description}>
                  {r.keywordFound ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />}
                  <span className="min-w-0">
                    <span className="font-medium">{r.rule.title}</span>
                    <span className="block text-xs text-muted-foreground">{r.keywordFound ? `Mentions: ${r.matched.join(", ")}` : "Not mentioned"}{r.rule.citation ? ` · ${r.rule.citation}` : ""}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
          {ai.enabled("check_deliverable") && (
            <Button onClick={askAi} disabled={!!ai.busy} className="justify-self-start">
              {ai.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Ask AI to review
            </Button>
          )}
        </DialogContent>
      </Dialog>
      {result && (
        <AiReviewDialog
          open={open && !!result}
          onOpenChange={(o) => {
            if (!o) {
              setResult(null);
              onOpenChange(false);
            }
          }}
          title={`AI review — ${deliverable.name}`}
          summary={result.out.summary}
          runId={result.runId}
          reviewer={ctx.actor}
          extra={findingsTable}
          sections={[
            { key: "missing", title: "Missing information → evidence log (Unknown)", items: (result.out.missing_info || []).map((m, i) => ({ id: String(i), label: m })) },
            { key: "edits", title: "Suggested edits → next actions", items: (result.out.suggested_edits || []).map((m, i) => ({ id: String(i), label: m })) },
          ]}
          onApply={async (sel) => {
            await addEvidence(ctx, (sel.missing || []).map((m) => ({ claim: m.label, deliverable_id: deliverable.id })));
            await addItems(ctx, "action", (sel.edits || []).map((m) => ({ title: m.label, owner_name: deliverable.owner_name })));
            const covered = findings.filter((f) => f.status === "covered").length;
            await log(ctx, `APD process check on "${deliverable.name}": ${covered}/${findings.length} topics covered (AI review)`);
            await ctx.reload();
            toast.success("Saved.");
          }}
        />
      )}
    </>
  );
}
