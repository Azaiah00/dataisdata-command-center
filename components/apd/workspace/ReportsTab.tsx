"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, FileText, Loader2, Plus, RefreshCw, Sparkles } from "lucide-react";
import { addDays, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PdfButton } from "@/components/ui/PdfButton";
import { Card, EmptyNote, ToneBadge, Warn, inputClass } from "../ui";
import { AiReviewDialog } from "../AiReviewDialog";
import type { WorkspaceCtx } from "./context";
import { useAi } from "./useAi";
import { log } from "./apply";
import { deleteRow, fmtDate, insertRow, iso, updateRow, weekBounds } from "@/lib/apd/data";
import { buildSnapshot, exportReportPdf, reportTitle, snapshotToText, type ReportSnapshot } from "@/lib/apd/report";
import type { ApdReport } from "@/lib/apd/types";

type ReportOut = { summary?: string; highlights?: string[]; asks?: string[] };

export function ReportsTab({ ctx }: { ctx: WorkspaceCtx }) {
  const { s, b } = ctx;
  const [week, setWeek] = useState<"this" | "last">("this");
  const [open, setOpen] = useState<ApdReport | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const ref = week === "this" ? new Date() : addDays(new Date(), -7);
      const { start, end } = weekBounds(ref);
      const snap = buildSnapshot(s, b, start, end);
      const r = await insertRow<ApdReport>("report", {
        project_id: b.project.id,
        title: reportTitle(b.project.name, start, end),
        week_start: start,
        week_end: end,
        body: snapshotToText(b.project.name, snap),
        snapshot: snap as unknown as Record<string, unknown>,
        status: "Draft",
        created_by: ctx.actor,
      });
      await log(ctx, `Weekly report drafted (week of ${fmtDate(start, "MMM d")})`);
      await ctx.reload();
      setOpen(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Card
        title="Weekly status reports"
        subtitle="Facts and counts are pulled from the project automatically. Edit the wording, optionally let AI polish the summary, then approve."
        action={
          ctx.canCreate && (
            <>
              <select className={inputClass + " h-8 w-auto text-xs"} value={week} onChange={(e) => setWeek(e.target.value as "this" | "last")} aria-label="Week">
                <option value="this">This week</option>
                <option value="last">Last week</option>
              </select>
              <Button size="sm" onClick={create} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Draft report
              </Button>
            </>
          )
        }
      >
        {b.reports.length === 0 ? (
          <EmptyNote>No reports yet.</EmptyNote>
        ) : (
          <ul className="divide-y divide-border">
            {b.reports.map((r) => (
              <li key={r.id}>
                <button type="button" className="flex w-full items-center gap-3 py-3 text-left hover:bg-muted/40" onClick={() => setOpen(r)}>
                  <FileText className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[#1e2c40]">{r.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {r.status === "Approved" ? `Approved by ${r.approved_by || "—"} · ${fmtDate(r.approved_at)}` : `Draft · ${fmtDate(r.created_at)}`}
                    </span>
                  </span>
                  {r.ai_assisted && <ToneBadge tone="violet">AI-assisted</ToneBadge>}
                  <ToneBadge tone={r.status === "Approved" ? "green" : "amber"}>{r.status}</ToneBadge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {open && <ReportDialog ctx={ctx} report={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function ReportDialog({ ctx, report, onClose }: { ctx: WorkspaceCtx; report: ApdReport; onClose: () => void }) {
  const { s, b } = ctx;
  const [body, setBody] = useState(report.body || "");
  const [snap, setSnap] = useState<ReportSnapshot>(report.snapshot as unknown as ReportSnapshot);
  const [clientVisible, setClientVisible] = useState(report.client_visible);
  const [aiUsed, setAiUsed] = useState(report.ai_assisted);
  const [saving, setSaving] = useState(false);
  const ai = useAi(ctx);
  const [review, setReview] = useState<{ out: ReportOut; runId: string | null } | null>(null);
  const [summaryDraft, setSummaryDraft] = useState("");
  const approved = report.status === "Approved";
  const dirty = body !== (report.body || "") || clientVisible !== report.client_visible;

  useEffect(() => {
    setBody(report.body || "");
  }, [report]);

  async function save(extra: Record<string, unknown> = {}) {
    setSaving(true);
    try {
      await updateRow("report", report.id, { body, snapshot: snap as unknown as Record<string, unknown>, client_visible: clientVisible, ai_assisted: aiUsed, ...extra });
      await ctx.reload();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function rebuild() {
    if (!window.confirm("Rebuild the report from the latest project data? Your edits to the text will be replaced.")) return;
    const start = report.week_start || weekBounds().start;
    const end = report.week_end || iso(addDays(parseISO(start), 6));
    const next = buildSnapshot(s, b, start, end);
    setSnap(next);
    setBody(snapshotToText(b.project.name, next));
    setAiUsed(false);
  }

  async function polish() {
    const res = await ai.run<ReportOut>("status_report", { project: b.project.name, state: b.project.state, apd_type: b.project.apd_type, snapshot: snap, current_text: body }, { summary: `Status report narrative — ${report.title}`, targetType: "report", targetId: report.id });
    if (!res) return;
    setSummaryDraft(res.output.summary || "");
    setReview({ out: res.output, runId: res.runId });
  }

  return (
    <>
      <Dialog open={!review} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{report.title}</DialogTitle>
            <DialogDescription>
              {approved ? `Approved by ${report.approved_by || "—"} on ${fmtDate(report.approved_at)}. Editing it puts it back to Draft.` : "Draft — review and approve before sending."}
            </DialogDescription>
          </DialogHeader>
          {snap?.health && (
            <div className="grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-4">
              {[
                ["Health", `${snap.health.level} · ${snap.health.score}`],
                ["Deliverables done", `${snap.totals.deliverablesDone}/${snap.totals.deliverables}`],
                ["Facts verified", `${snap.totals.evidenceVerified}/${snap.totals.evidenceTotal}`],
                ["Overdue", String(snap.overdue.length)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-muted/60 p-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{k}</p>
                  <p className="font-semibold">{v}</p>
                </div>
              ))}
            </div>
          )}
          <Textarea rows={18} className="font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} readOnly={!ctx.canEdit} />
          <p className="text-xs text-muted-foreground">Lines starting with “## ” become headings and “- ” become bullets in the PDF.</p>
          {aiUsed && <Warn>Part of this report was written with AI. Read it through before approving.</Warn>}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={clientVisible} onCheckedChange={(c) => setClientVisible(c === true)} disabled={!ctx.canEdit} /> Share with client (future client login)
          </label>
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {ctx.canEdit && (
                <Button variant="outline" size="sm" onClick={rebuild}>
                  <RefreshCw className="h-4 w-4" /> Rebuild from data
                </Button>
              )}
              {ctx.canEdit && ai.enabled("status_report") && (
                <Button variant="outline" size="sm" onClick={polish} disabled={!!ai.busy}>
                  {ai.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-violet-600" />} Write summary with AI
                </Button>
              )}
              <PdfButton
                onExport={async () => {
                  if (dirty && ctx.canEdit) await save(approved ? { status: "Draft", approved_by: null, approved_at: null } : {});
                  await exportReportPdf({ ...report, body, snapshot: snap as unknown as Record<string, unknown>, ai_assisted: aiUsed, ...(dirty ? { status: "Draft" } : {}) }, b.project.name, ctx.actor || undefined);
                }}
              />
              {ctx.canDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={async () => {
                    if (!window.confirm("Delete this report?")) return;
                    await deleteRow("report", report.id);
                    await ctx.reload();
                    onClose();
                  }}
                >
                  Delete
                </Button>
              )}
            </div>
            {ctx.canEdit && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={saving}
                  onClick={async () => {
                    if (await save(approved && dirty ? { status: "Draft", approved_by: null, approved_at: null } : {})) {
                      toast.success("Saved.");
                      onClose();
                    }
                  }}
                >
                  Save draft
                </Button>
                {(!approved || dirty) && (
                  <Button
                    disabled={saving}
                    onClick={async () => {
                      if (await save({ status: "Approved", approved_by: ctx.actor, approved_at: new Date().toISOString() })) {
                        await log(ctx, `Weekly report approved: ${report.title}`);
                        toast.success("Report approved.");
                        onClose();
                      }
                    }}
                  >
                    <BadgeCheck className="h-4 w-4" /> Approve
                  </Button>
                )}
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {review && (
        <AiReviewDialog
          open={!!review}
          onOpenChange={(o) => !o && setReview(null)}
          title="AI status report narrative"
          runId={review.runId}
          reviewer={ctx.actor}
          applyLabel="Put into report"
          extra={
            <label className="grid gap-1.5 text-sm font-semibold">
              Summary (edit as needed)
              <Textarea rows={5} value={summaryDraft} onChange={(e) => setSummaryDraft(e.target.value)} />
            </label>
          }
          sections={[
            { key: "highlights", title: "Highlights", items: (review.out.highlights || []).map((h, i) => ({ id: String(i), label: h })) },
            { key: "asks", title: "Asks / needs", items: (review.out.asks || []).map((h, i) => ({ id: String(i), label: h })) },
          ]}
          onApply={async (sel) => {
            let next = body;
            const summaryBlock = `## Summary\n${summaryDraft.trim()}`;
            next = /## Summary\n[\s\S]*?(?=\n## |$)/.test(next) ? next.replace(/## Summary\n[\s\S]*?(?=\n## |$)/, summaryBlock) : `${summaryBlock}\n\n${next}`;
            const block = (title: string, items: { label: string }[]) => (items.length ? `\n\n## ${title}\n${items.map((i) => `- ${i.label}`).join("\n")}` : "");
            next = next.replace(/\n\n## (Highlights|Asks \/ needs)\n[\s\S]*?(?=\n## |$)/g, "");
            const idx = next.indexOf("\n\n## ", next.indexOf("## Summary") + 3);
            const inject = block("Highlights", sel.highlights || []) + block("Asks / needs", sel.asks || []);
            next = idx > -1 ? next.slice(0, idx) + inject + next.slice(idx) : next + inject;
            setBody(next);
            setAiUsed(true);
          }}
        />
      )}
    </>
  );
}
