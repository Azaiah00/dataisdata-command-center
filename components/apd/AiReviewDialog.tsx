"use client";

/**
 * Human review step for every AI draft: the person ticks what to keep, edits text if needed,
 * and only then is anything saved to the project. The run is logged as Accepted / Partly accepted / Rejected.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { AiDraftNotice } from "./ui";
import { reviewAiRun } from "@/lib/apd/ai";

export interface ReviewItem {
  id: string;
  label: string;
  detail?: string;
  /** Pre-ticked? Defaults to true. */
  checked?: boolean;
  editable?: boolean;
}
export interface ReviewSection {
  key: string;
  title: string;
  hint?: string;
  items: ReviewItem[];
}

export function AiReviewDialog({
  open,
  onOpenChange,
  title,
  summary,
  sections,
  runId,
  reviewer,
  onApply,
  applyLabel = "Add selected to project",
  extra,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  summary?: string;
  sections: ReviewSection[];
  runId: string | null;
  reviewer: string | null;
  onApply: (selected: Record<string, ReviewItem[]>) => Promise<void>;
  applyLabel?: string;
  extra?: React.ReactNode;
}) {
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const p: Record<string, boolean> = {};
    const l: Record<string, string> = {};
    sections.forEach((sec) => sec.items.forEach((it) => ((p[sec.key + it.id] = it.checked !== false), (l[sec.key + it.id] = it.label))));
    setPicked(p);
    setLabels(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const chosen = Object.values(picked).filter(Boolean).length;

  async function apply() {
    setBusy(true);
    try {
      const out: Record<string, ReviewItem[]> = {};
      for (const sec of sections) out[sec.key] = sec.items.filter((it) => picked[sec.key + it.id]).map((it) => ({ ...it, label: labels[sec.key + it.id] || it.label }));
      await onApply(out);
      await reviewAiRun(runId, chosen === 0 ? "Rejected" : chosen === total ? "Accepted" : "Partly accepted", reviewer);
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    await reviewAiRun(runId, "Rejected", reviewer);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-600" /> {title}
          </DialogTitle>
          <DialogDescription>Tick what to keep. You can edit the wording first.</DialogDescription>
        </DialogHeader>
        <AiDraftNotice />
        {summary && <p className="whitespace-pre-wrap rounded-2xl bg-muted/60 p-4 text-sm text-foreground">{summary}</p>}
        {extra}
        {sections.map((sec) =>
          sec.items.length ? (
            <div key={sec.key} className="grid gap-2">
              <p className="text-sm font-bold text-[#1e2c40]">
                {sec.title} <span className="font-normal text-muted-foreground">({sec.items.length})</span>
              </p>
              {sec.hint && <p className="-mt-1 text-xs text-muted-foreground">{sec.hint}</p>}
              {sec.items.map((it) => {
                const k = sec.key + it.id;
                return (
                  <label key={k} className="flex items-start gap-2.5 rounded-xl p-2 ring-1 ring-border">
                    <Checkbox className="mt-1" checked={!!picked[k]} onCheckedChange={(c) => setPicked((p) => ({ ...p, [k]: c === true }))} />
                    <span className="grid min-w-0 flex-1 gap-1">
                      {it.editable !== false ? (
                        <Input className="h-8" value={labels[k] ?? it.label} onChange={(e) => setLabels((p) => ({ ...p, [k]: e.target.value }))} />
                      ) : (
                        <span className="text-sm font-medium">{it.label}</span>
                      )}
                      {it.detail && <span className="text-xs text-muted-foreground">{it.detail}</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          ) : null
        )}
        {total === 0 && !summary && <p className="text-sm text-muted-foreground">The AI didn&apos;t suggest anything.</p>}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={discard} disabled={busy}>
            Discard draft
          </Button>
          <Button onClick={apply} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {applyLabel}
            {total ? ` (${chosen})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
