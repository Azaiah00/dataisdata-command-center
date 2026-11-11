"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertOctagon, CalendarClock, CheckCircle2, Loader2, Pencil, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, ChoiceBadge, EmptyNote, HealthBadge, inputClass } from "../ui";
import { RecordDialog, formatCustom } from "../RecordDialog";
import { AiReviewDialog, type ReviewSection } from "../AiReviewDialog";
import { fieldsFor, type WorkspaceCtx } from "./context";
import { useAi } from "./useAi";
import { addEvidence, addItems, addPhaseWithDeliverables, log } from "./apply";
import { daysUntil, deleteRow, fmtDate, insertRow, isOverdue, updateRow } from "@/lib/apd/data";
import { customFieldsFor, isDone, kindOf } from "@/lib/apd/settings";
import { HEALTH_LEVELS, type Health } from "@/lib/apd/health";
import type { ApdKeyDate } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

type PlanOut = {
  summary?: string;
  phases?: { name: string; description?: string; deliverables?: { name: string; description?: string; owner_role?: string; checklist?: string[] }[] }[];
  risks?: { title: string; details?: string }[];
  open_questions?: string[];
};
type MissingOut = { summary?: string; questions?: { claim: string; category?: string; importance?: string; why?: string }[] };

export function OverviewTab({ ctx, health }: { ctx: WorkspaceCtx; health: Health }) {
  const { s, b } = ctx;
  const p = b.project;
  const [dateEdit, setDateEdit] = useState<ApdKeyDate | "new" | null>(null);
  const [notes, setNotes] = useState("");
  const ai = useAi(ctx);
  const [review, setReview] = useState<{ title: string; summary?: string; sections: ReviewSection[]; runId: string | null; apply: (sel: Record<string, { id: string; label: string }[]>) => Promise<void>; extra?: React.ReactNode } | null>(null);

  const iDone = (st: string | null) => isDone(s, "item_status", st);
  const actions = b.items
    .filter((i) => i.kind === "action" && !iDone(i.status))
    .sort((a, c) => (a.due_date || "9999").localeCompare(c.due_date || "9999"))
    .slice(0, 8);
  const blockers = b.items.filter((i) => (i.kind === "blocker" || i.kind === "approval") && !iDone(i.status));
  const decisions = b.items.filter((i) => i.kind === "decision").slice(0, 5);
  const dates = [...b.keyDates].sort((a, c) => (a.date || "9999").localeCompare(c.date || "9999"));
  const custom = customFieldsFor(s, "project");

  /* ---------------- deterministic gap scan (no AI) ---------------- */
  const gaps = useMemo(() => {
    const g: string[] = [];
    if (!p.apd_type) g.push("APD type is not set");
    if (!p.start_date) g.push("Start date is not set");
    if (!p.target_date) g.push("Target completion date is not set");
    if (!p.federal_fiscal_year) g.push("Federal fiscal year is not set");
    const noDate = b.keyDates.filter((k) => !k.date).length;
    if (noDate) g.push(`${noDate} key date${noDate === 1 ? " has" : "s have"} no date`);
    const noOwner = b.deliverables.filter((d) => !d.owner_name && !isDone(s, "deliverable_status", d.status)).length;
    if (noOwner) g.push(`${noOwner} deliverable${noOwner === 1 ? " has" : "s have"} no owner`);
    const noDue = b.deliverables.filter((d) => !d.due_date && !isDone(s, "deliverable_status", d.status)).length;
    if (noDue) g.push(`${noDue} deliverable${noDue === 1 ? " has" : "s have"} no due date`);
    const approvers = b.deliverables.filter((d) => d.requires_approval && !d.approver_name).length;
    if (approvers) g.push(`${approvers} deliverable${approvers === 1 ? " needs" : "s need"} an approver named`);
    if (!b.team.length) g.push("No team members added yet");
    const unknown = b.evidence.filter((e) => !isDone(s, "evidence_status", e.status)).length;
    if (unknown) g.push(`${unknown} fact${unknown === 1 ? "" : "s"} in the evidence log still unverified`);
    return g;
  }, [p, b, s]);

  const projectInfo = () => ({
    name: p.name,
    state: p.state,
    agency: p.agency_name,
    relationship: p.client_type,
    apd_type: p.apd_type || "unknown",
    current_phase: p.current_phase,
    federal_fiscal_year: p.federal_fiscal_year,
    start_date: p.start_date,
    target_date: p.target_date,
    summary: p.summary,
  });

  async function draftPlan() {
    const res = await ai.run<PlanOut>(
      "draft_plan",
      {
        project: projectInfo(),
        existing_plan: b.phases.map((ph) => ({ phase: ph.name, deliverables: b.deliverables.filter((d) => d.phase_id === ph.id).map((d) => d.name) })),
        roles: s.lists.team_role.map((r) => r.value),
        team_notes: notes || null,
      },
      { summary: `Draft plan for ${p.name}` }
    );
    if (!res) return;
    const o = res.output;
    const deliverables = (o.phases || []).flatMap((ph, i) =>
      (ph.deliverables || []).map((d, j) => ({ id: `d${i}-${j}`, label: d.name, detail: `Phase: ${ph.name}${d.owner_role ? ` · ${d.owner_role}` : ""}${d.checklist?.length ? ` · ${d.checklist.length} checklist items` : ""}`, phase: ph, d }))
    );
    setReview({
      title: "AI project plan draft",
      summary: o.summary,
      runId: res.runId,
      sections: [
        { key: "deliverables", title: "Deliverables", hint: "New phases are created when needed.", items: deliverables },
        { key: "risks", title: "Risks", items: (o.risks || []).map((r, i) => ({ id: String(i), label: r.title, detail: r.details })) },
        { key: "questions", title: "Open questions → evidence log (Unknown)", items: (o.open_questions || []).map((q, i) => ({ id: String(i), label: q })) },
      ],
      apply: async (sel) => {
        const byPhase = new Map<string, { desc: string | null; list: { name: string; description?: string; owner_name?: string; checklist?: string[] }[] }>();
        for (const it of sel.deliverables || []) {
          const src = deliverables.find((x) => x.id === it.id);
          if (!src) continue;
          const key = src.phase.name;
          if (!byPhase.has(key)) byPhase.set(key, { desc: src.phase.description || null, list: [] });
          byPhase.get(key)!.list.push({ name: it.label, description: src.d.description, owner_name: src.d.owner_role, checklist: src.d.checklist });
        }
        let i = 0;
        for (const [name, v] of byPhase) await addPhaseWithDeliverables(ctx, name, v.desc, v.list, i++);
        await addItems(ctx, "risk", (sel.risks || []).map((r) => ({ title: r.label, details: (o.risks || [])[Number(r.id)]?.details })));
        await addEvidence(ctx, (sel.questions || []).map((q) => ({ claim: q.label })));
        await log(ctx, "Accepted parts of an AI plan draft");
        await ctx.reload();
        toast.success("Added to the project.");
      },
    });
  }

  async function findMissing() {
    const res = await ai.run<MissingOut>(
      "find_missing",
      {
        project: projectInfo(),
        gaps_found_by_system: gaps,
        evidence: b.evidence.map((e) => ({ fact: e.claim, status: e.status, source: e.source || null })),
        deliverables: b.deliverables.map((d) => ({ name: d.name, status: d.status, owner: d.owner_name, due: d.due_date })),
        key_dates: b.keyDates.map((k) => ({ label: k.label, date: k.date, status: k.status })),
        open_logs: b.items.filter((i) => !iDone(i.status)).map((i) => ({ kind: i.kind, title: i.title })),
        team: b.team.map((t) => ({ name: t.person_name, role: t.role })),
        team_notes: notes || null,
      },
      { summary: `Missing information scan for ${p.name}` }
    );
    if (!res) return;
    const qs = res.output.questions || [];
    setReview({
      title: "Missing information (AI)",
      summary: res.output.summary,
      runId: res.runId,
      sections: [{ key: "q", title: "Facts to confirm → evidence log (Unknown)", items: qs.map((q, i) => ({ id: String(i), label: q.claim, detail: [q.importance, q.category, q.why].filter(Boolean).join(" · ") })) }],
      apply: async (sel) => {
        await addEvidence(ctx, (sel.q || []).map((x) => ({ claim: x.label, category: qs[Number(x.id)]?.category, importance: qs[Number(x.id)]?.importance, notes: qs[Number(x.id)]?.why })));
        await log(ctx, `Added ${sel.q?.length || 0} facts to confirm from an AI missing-information scan`);
        await ctx.reload();
        toast.success("Added to the evidence log.");
      },
    });
  }

  async function setOverride(level: string) {
    const note = level ? window.prompt("Why are you setting the health manually? (shown on the project)", p.health_note || "") : null;
    await updateRow("project", p.id, { health_override: level || null, health_note: level ? note || null : null });
    await log(ctx, level ? `Health set manually to ${level}` : "Health back to automatic");
    await ctx.reload();
  }

  const kd = dateEdit === "new" ? { label: "", custom: {} } : dateEdit;

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card
          tour="apd-health"
          title="Project health"
          subtitle="Worked out from overdue work, blockers, risks, unverified facts and missed dates."
          action={
            ctx.canEdit && (
              <select className={inputClass + " h-8 w-auto text-xs"} value={p.health_override || ""} onChange={(e) => setOverride(e.target.value)} aria-label="Health setting">
                <option value="">Automatic</option>
                {HEALTH_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    Set to {l}
                  </option>
                ))}
              </select>
            )
          }
        >
          <div className="flex items-center gap-4">
            <div className={cn("grid h-20 w-20 shrink-0 place-items-center rounded-full text-2xl font-bold ring-8", health.tone === "green" ? "text-emerald-700 ring-emerald-100" : health.tone === "amber" ? "text-amber-700 ring-amber-100" : "text-red-700 ring-red-100")}>
              {health.score}
            </div>
            <div className="min-w-0">
              <HealthBadge level={health.level} />
              <ul className="mt-2 space-y-1 text-sm text-[#1e2c40]">
                {health.reasons.map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
        <Card
          title="Key dates"
          action={
            ctx.canCreate && (
              <Button size="sm" variant="outline" onClick={() => setDateEdit("new")}>
                <Plus className="h-4 w-4" /> Add date
              </Button>
            )
          }
        >
          {dates.length === 0 ? (
            <EmptyNote>No key dates yet.</EmptyNote>
          ) : (
            <ul className="divide-y divide-border">
              {dates.map((k) => {
                const n = daysUntil(k.date);
                const done = isDone(s, "key_date_status", k.status);
                const late = !!k.date && !done && (n ?? 0) < 0;
                return (
                  <li key={k.id}>
                    <button type="button" className="flex w-full items-center gap-3 py-2 text-left hover:bg-muted/40" onClick={() => ctx.canEdit && setDateEdit(k)} disabled={!ctx.canEdit}>
                      <CalendarClock className={cn("h-4 w-4 shrink-0", late ? "text-red-600" : "text-primary")} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[#1e2c40]">{k.label}</span>
                        <span className={cn("text-xs", late ? "font-semibold text-red-600" : "text-muted-foreground")}>
                          {k.date ? `${fmtDate(k.date)}${done ? "" : n === 0 ? " · today" : n! > 0 ? ` · in ${n} days` : ` · ${-n!} days ago`}` : "Date not set"}
                        </span>
                      </span>
                      {k.kind && <ChoiceBadge s={s} list="key_date_kind" value={k.kind} />}
                      <ChoiceBadge s={s} list="key_date_status" value={k.status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={kindOf(s, "action").label} subtitle="Open, soonest first." action={<Button size="sm" variant="ghost" onClick={() => ctx.openTab("logs")}>All logs</Button>}>
          {actions.length === 0 ? (
            <EmptyNote>No open actions.</EmptyNote>
          ) : (
            <ul className="space-y-2">
              {actions.map((a) => {
                const late = isOverdue(a.due_date, false);
                return (
                  <li key={a.id} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-[#1e2c40]">{a.title}</span>
                      <span className={cn("block text-xs", late ? "font-semibold text-red-600" : "text-muted-foreground")}>
                        {a.owner_name || "No owner"} · {a.due_date ? `${late ? "was due" : "due"} ${fmtDate(a.due_date, "MMM d")}` : "no due date"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title={`${kindOf(s, "blocker").label} & ${kindOf(s, "approval").label.toLowerCase()} pending`}>
          {blockers.length === 0 ? (
            <EmptyNote>Nothing blocked or waiting for approval.</EmptyNote>
          ) : (
            <ul className="space-y-2">
              {blockers.map((x) => (
                <li key={x.id} className="flex items-start gap-2 text-sm">
                  <AlertOctagon className={cn("mt-0.5 h-4 w-4 shrink-0", x.kind === "blocker" ? "text-red-600" : "text-emerald-600")} />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-[#1e2c40]">{x.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {kindOf(s, x.kind).singular} · {x.owner_name || "No owner"}
                      {x.due_date ? ` · due ${fmtDate(x.due_date, "MMM d")}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card tour="apd-ai" title="AI assistant" subtitle="Drafts only — you choose what gets added. Don't include patient information.">
          <div className="grid gap-3">
            <Textarea rows={3} placeholder="Anything the AI should know (optional) — e.g. scope notes from the kickoff" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {ai.enabled("draft_plan") && (
                <Button variant="outline" onClick={draftPlan} disabled={!!ai.busy || !ctx.canCreate}>
                  {ai.busy === "draft_plan" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-violet-600" />} Draft project plan
                </Button>
              )}
              {ai.enabled("find_missing") && (
                <Button variant="outline" onClick={findMissing} disabled={!!ai.busy || !ctx.canCreate}>
                  {ai.busy === "find_missing" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-violet-600" />} Find missing information
                </Button>
              )}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Gaps found automatically</p>
              {gaps.length ? (
                <ul className="mt-1.5 space-y-1 text-sm text-[#1e2c40]">
                  {gaps.map((g) => (
                    <li key={g}>• {g}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-sm text-muted-foreground">No obvious gaps.</p>
              )}
            </div>
          </div>
        </Card>
        <Card title="Project details">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[
              ["APD type", p.apd_type],
              ["Current phase", p.current_phase],
              ["Federal fiscal year", p.federal_fiscal_year],
              ["Project lead", p.owner_name],
              ["Start", p.start_date ? fmtDate(p.start_date) : null],
              ["Target", p.target_date ? fmtDate(p.target_date) : null],
              ["CRM account", ctx.refs.accounts?.find((a) => a.value === p.account_id)?.label],
              ["Engagement", ctx.refs.engagements?.find((a) => a.value === p.engagement_id)?.label],
              ...custom.map((f) => [f.label, formatCustom(f, p.custom?.[f.key])] as [string, string]),
            ].map(([k, v]) => (
              <div key={k as string} className="flex justify-between gap-3 border-b border-border/60 pb-1.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium text-[#1e2c40]">{v || "—"}</dd>
              </div>
            ))}
          </dl>
          {p.summary && <p className="mt-3 whitespace-pre-wrap text-sm text-[#1e2c40]">{p.summary}</p>}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`Recent ${kindOf(s, "decision").label.toLowerCase()}`}>
          {decisions.length === 0 ? (
            <EmptyNote>No decisions recorded.</EmptyNote>
          ) : (
            <ul className="space-y-2 text-sm">
              {decisions.map((d) => (
                <li key={d.id}>
                  <span className="font-medium text-[#1e2c40]">{d.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[d.decided_by, d.decision_date ? fmtDate(d.decision_date) : null].filter(Boolean).join(" · ") || "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Activity">
          {b.activity.length === 0 ? (
            <EmptyNote>No activity yet.</EmptyNote>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1 text-sm">
              {b.activity.slice(0, 25).map((a) => (
                <li key={a.id} className="flex gap-2">
                  <Pencil className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />
                  <span>
                    {a.message}
                    <span className="block text-xs text-muted-foreground">
                      {a.actor_name || "Someone"} · {fmtDate(a.created_at, "MMM d, h:mm a")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {kd && (
        <RecordDialog
          open={!!dateEdit}
          onOpenChange={(o) => !o && setDateEdit(null)}
          title={dateEdit === "new" ? "Add key date" : "Edit key date"}
          fields={fieldsFor(s, "key_date")}
          initial={kd as unknown as Record<string, unknown>}
          settings={s}
          people={ctx.people}
          onSave={async (core, custom) => {
            if (dateEdit === "new") {
              await insertRow("key_date", { ...core, custom, project_id: p.id, sort_order: (b.keyDates.length + 1) * 10 });
              await log(ctx, `Key date added: ${core.label}`);
            } else if (dateEdit) {
              await updateRow("key_date", dateEdit.id, { ...core, custom });
              await log(ctx, `Key date updated: ${core.label}${core.date ? ` (${fmtDate(core.date as string)})` : ""}`);
            }
            await ctx.reload();
          }}
          onDelete={
            dateEdit !== "new" && dateEdit && ctx.canDelete
              ? async () => {
                  await deleteRow("key_date", dateEdit.id);
                  await ctx.reload();
                }
              : undefined
          }
        />
      )}
      {review && (
        <AiReviewDialog open={!!review} onOpenChange={(o) => !o && setReview(null)} title={review.title} summary={review.summary} sections={review.sections} runId={review.runId} reviewer={ctx.actor} onApply={review.apply} extra={review.extra} />
      )}
    </div>
  );
}
