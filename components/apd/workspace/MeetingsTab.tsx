"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Loader2, Plus, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, ChoiceBadge, EmptyNote, ToneBadge } from "../ui";
import { RecordDialog } from "../RecordDialog";
import { AiReviewDialog, type ReviewSection } from "../AiReviewDialog";
import { fieldsFor, type WorkspaceCtx } from "./context";
import { useAi } from "./useAi";
import { addEvidence, addItems, log } from "./apply";
import { deleteRow, fmtDate, insertRow, today, updateRow } from "@/lib/apd/data";
import type { ApdMeeting } from "@/lib/apd/types";

type SummaryOut = {
  summary?: string;
  decisions?: { title: string; decided_by?: string | null }[];
  actions?: { title: string; owner?: string | null; due_date?: string | null }[];
  risks?: { title: string; details?: string }[];
  open_questions?: string[];
};

export function MeetingsTab({ ctx }: { ctx: WorkspaceCtx }) {
  const { s, b } = ctx;
  const [edit, setEdit] = useState<ApdMeeting | "new" | null>(null);
  const ai = useAi(ctx);
  const [review, setReview] = useState<{ m: ApdMeeting; out: SummaryOut; runId: string | null; sections: ReviewSection[] } | null>(null);
  const [summaryDraft, setSummaryDraft] = useState("");

  async function summarize(m: ApdMeeting) {
    if (!m.notes || m.notes.trim().length < 30) return toast.error("Add the meeting notes first.");
    const res = await ai.run<SummaryOut>(
      "summarize_meeting",
      { title: m.title, date: m.meeting_date, attendees: m.attendees, agenda: m.agenda, notes: m.notes, team_names: ctx.people, today: today() },
      { key: m.id, summary: `Summarize meeting "${m.title}"`, targetType: "meeting", targetId: m.id }
    );
    if (!res) return;
    const o = res.output;
    setSummaryDraft(o.summary || "");
    setReview({
      m,
      out: o,
      runId: res.runId,
      sections: [
        { key: "decisions", title: "Decisions → Decisions log", items: (o.decisions || []).map((d, i) => ({ id: String(i), label: d.title, detail: d.decided_by ? `Decided by ${d.decided_by}` : undefined })) },
        { key: "actions", title: "Action items → Next actions", items: (o.actions || []).map((a, i) => ({ id: String(i), label: a.title, detail: [a.owner, a.due_date ? `due ${a.due_date}` : null].filter(Boolean).join(" · ") || undefined })) },
        { key: "risks", title: "Risks → Risks log", items: (o.risks || []).map((r, i) => ({ id: String(i), label: r.title, detail: r.details })) },
        { key: "questions", title: "Open questions → evidence log (Unknown)", items: (o.open_questions || []).map((q, i) => ({ id: String(i), label: q })) },
      ],
    });
  }

  return (
    <div className="grid gap-4">
      <Card
        title="Meetings"
        subtitle="Keep notes here. The AI summary pulls out decisions and actions for you to approve."
        action={
          ctx.canCreate && (
            <Button size="sm" onClick={() => setEdit("new")}>
              <Plus className="h-4 w-4" /> Add meeting
            </Button>
          )
        }
      >
        {b.meetings.length === 0 ? (
          <EmptyNote>No meetings recorded yet.</EmptyNote>
        ) : (
          <div className="grid gap-3">
            {b.meetings.map((m) => {
              const linked = b.items.filter((i) => i.meeting_id === m.id).length;
              return (
                <div key={m.id} className="grid gap-2 rounded-2xl p-4 ring-1 ring-border">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <button type="button" className="min-w-0 text-left" onClick={() => setEdit(m)}>
                      <p className="font-semibold text-[#1e2c40]">{m.title}</p>
                      <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" /> {fmtDate(m.meeting_date)}
                        </span>
                        {m.attendees && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" /> {m.attendees}
                          </span>
                        )}
                        {linked > 0 && <span>{linked} log item{linked === 1 ? "" : "s"} from this meeting</span>}
                      </p>
                    </button>
                    <div className="flex items-center gap-2">
                      {m.meeting_type && <ChoiceBadge s={s} list="meeting_type" value={m.meeting_type} />}
                      {m.summary_status === "approved" && <ToneBadge tone="green">Summary reviewed</ToneBadge>}
                      {ai.enabled("summarize_meeting") && ctx.canCreate && (
                        <Button size="sm" variant="outline" onClick={() => summarize(m)} disabled={!!ai.busy}>
                          {ai.busy === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-violet-600" />}
                          {m.summary ? "Re-summarize" : "Summarize with AI"}
                        </Button>
                      )}
                    </div>
                  </div>
                  {m.summary ? (
                    <p className="whitespace-pre-wrap rounded-xl bg-muted/50 p-3 text-sm text-[#1e2c40]">{m.summary}</p>
                  ) : m.notes ? (
                    <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{m.notes}</p>
                  ) : null}
                  {m.summary_reviewed_by && <p className="text-xs text-muted-foreground">Summary reviewed by {m.summary_reviewed_by}</p>}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {edit && (
        <RecordDialog
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          title={edit === "new" ? "Add meeting" : edit.title}
          fields={[...fieldsFor(s, "meeting"), ...(edit !== "new" && edit.summary ? [{ key: "summary", label: "Summary", type: "textarea" as const, wide: true }] : [])]}
          initial={(edit === "new" ? { title: "", meeting_date: today(), custom: {} } : edit) as unknown as Record<string, unknown>}
          settings={s}
          people={ctx.people}
          onSave={async (core, custom) => {
            if (edit === "new") {
              await insertRow("meeting", { ...core, custom, project_id: b.project.id, created_by: ctx.actor });
              await log(ctx, `Meeting added: ${core.title}`);
            } else {
              await updateRow("meeting", edit.id, { ...core, custom });
            }
            await ctx.reload();
          }}
          onDelete={
            edit !== "new" && ctx.canDelete
              ? async () => {
                  await deleteRow("meeting", edit.id);
                  await ctx.reload();
                }
              : undefined
          }
        />
      )}
      {review && (
        <AiReviewDialog
          open={!!review}
          onOpenChange={(o) => !o && setReview(null)}
          title={`Meeting summary — ${review.m.title}`}
          runId={review.runId}
          reviewer={ctx.actor}
          sections={review.sections}
          applyLabel="Save summary & selected items"
          extra={
            <label className="grid gap-1.5 text-sm font-semibold">
              Summary (edit as needed)
              <Textarea rows={6} value={summaryDraft} onChange={(e) => setSummaryDraft(e.target.value)} />
            </label>
          }
          onApply={async (sel) => {
            const o = review.out;
            const mid = review.m.id;
            await updateRow("meeting", mid, { summary: summaryDraft || null, summary_status: "approved", summary_reviewed_by: ctx.actor });
            await addItems(ctx, "decision", (sel.decisions || []).map((d) => ({ title: d.label, decided_by: o.decisions?.[Number(d.id)]?.decided_by || null, meeting_id: mid })), "meeting");
            await addItems(ctx, "action", (sel.actions || []).map((a) => ({ title: a.label, owner_name: o.actions?.[Number(a.id)]?.owner || null, due_date: o.actions?.[Number(a.id)]?.due_date || null, meeting_id: mid })), "meeting");
            await addItems(ctx, "risk", (sel.risks || []).map((r) => ({ title: r.label, details: o.risks?.[Number(r.id)]?.details, meeting_id: mid })), "meeting");
            await addEvidence(ctx, (sel.questions || []).map((q) => ({ claim: q.label, notes: `From meeting: ${review.m.title}` })));
            await log(ctx, `Meeting summary reviewed: ${review.m.title}`);
            await ctx.reload();
            toast.success("Saved.");
          }}
        />
      )}
    </div>
  );
}
