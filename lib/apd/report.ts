"use client";

/**
 * Weekly status report — the facts and numbers are pulled together by plain code from the project's
 * records. AI (optional) only rewrites the narrative; a person approves the report before it is final.
 */
import { addDays, parseISO } from "date-fns";
import { computeHealth, type Health } from "./health";
import { fmtDate, iso, isOverdue } from "./data";
import { isDone, kindOf } from "./settings";
import type { ApdReport, ApdSettings, ProjectBundle } from "./types";

export interface ReportSnapshot {
  weekStart: string;
  weekEnd: string;
  health: Pick<Health, "score" | "level" | "reasons">;
  totals: { deliverables: number; deliverablesDone: number; evidenceTotal: number; evidenceVerified: number };
  completed: string[];
  comingUp: string[];
  overdue: string[];
  blockers: string[];
  risks: string[];
  decisions: string[];
  approvalsPending: string[];
  unknowns: string[];
  keyDates: string[];
}

const inWeek = (d: string | null | undefined, s: string, e: string) => !!d && d.slice(0, 10) >= s && d.slice(0, 10) <= e;

export function buildSnapshot(s: ApdSettings, b: ProjectBundle, weekStart: string, weekEnd: string): ReportSnapshot {
  const health = computeHealth(s, b.project, b.deliverables, b.items, b.evidence, b.keyDates);
  const dDone = (st: string | null) => isDone(s, "deliverable_status", st);
  const iDone = (st: string | null) => isDone(s, "item_status", st);
  const next7 = iso(addDays(parseISO(weekEnd), 7));
  const next30 = iso(addDays(parseISO(weekEnd), 30));
  const label = (kind: string) => kindOf(s, kind).singular;

  const completed = [
    ...b.deliverables.filter((d) => dDone(d.status) && inWeek(d.completed_at || d.approved_at || d.updated_at, weekStart, weekEnd)).map((d) => `Deliverable: ${d.name} (${d.status})`),
    ...b.items.filter((i) => iDone(i.status) && inWeek(i.closed_at, weekStart, weekEnd) && i.kind !== "decision").map((i) => `${label(i.kind)}: ${i.title}`),
    ...b.evidence.filter((e) => isDone(s, "evidence_status", e.status) && inWeek(e.verified_at, weekStart, weekEnd)).map((e) => `Verified: ${e.claim}`),
  ];
  const comingUp = [
    ...b.deliverables.filter((d) => !dDone(d.status) && d.due_date && d.due_date > weekEnd && d.due_date <= next7).map((d) => `${d.name} — due ${fmtDate(d.due_date, "MMM d")}${d.owner_name ? ` (${d.owner_name})` : ""}`),
    ...b.items.filter((i) => !iDone(i.status) && i.due_date && i.due_date > weekEnd && i.due_date <= next7).map((i) => `${label(i.kind)}: ${i.title} — due ${fmtDate(i.due_date, "MMM d")}${i.owner_name ? ` (${i.owner_name})` : ""}`),
  ];
  const overdue = [
    ...b.deliverables.filter((d) => isOverdue(d.due_date, dDone(d.status))).map((d) => `${d.name} — was due ${fmtDate(d.due_date, "MMM d")}${d.owner_name ? ` (${d.owner_name})` : ""}`),
    ...b.items.filter((i) => i.kind !== "risk" && isOverdue(i.due_date, iDone(i.status))).map((i) => `${label(i.kind)}: ${i.title} — was due ${fmtDate(i.due_date, "MMM d")}`),
  ];
  const open = (kind: string) => b.items.filter((i) => i.kind === kind && !iDone(i.status));
  return {
    weekStart,
    weekEnd,
    health: { score: health.score, level: health.level, reasons: health.reasons },
    totals: {
      deliverables: b.deliverables.length,
      deliverablesDone: b.deliverables.filter((d) => dDone(d.status)).length,
      evidenceTotal: b.evidence.length,
      evidenceVerified: b.evidence.filter((e) => isDone(s, "evidence_status", e.status)).length,
    },
    completed,
    comingUp,
    overdue,
    blockers: open("blocker").map((i) => `${i.title}${i.owner_name ? ` (${i.owner_name})` : ""}`),
    risks: open("risk")
      .filter((i) => i.likelihood === "High" || i.impact === "High" || i.priority === "Critical" || i.priority === "High")
      .map((i) => `${i.title}${i.resolution ? ` — plan: ${i.resolution}` : ""}`),
    decisions: b.items.filter((i) => i.kind === "decision" && inWeek(i.decision_date || i.created_at, weekStart, weekEnd)).map((i) => `${i.title}${i.decided_by ? ` (${i.decided_by})` : ""}`),
    approvalsPending: open("approval").map((i) => `${i.title}${i.owner_name ? ` — waiting on ${i.owner_name}` : ""}`),
    unknowns: b.evidence
      .filter((e) => !isDone(s, "evidence_status", e.status) && (e.importance === "Critical" || e.importance === "High"))
      .map((e) => `${e.claim} (${e.status})`),
    keyDates: b.keyDates
      .filter((k) => k.date && k.date >= weekStart && k.date <= next30 && !isDone(s, "key_date_status", k.status))
      .map((k) => `${fmtDate(k.date, "MMM d")} — ${k.label}${k.status ? ` (${k.status})` : ""}`),
  };
}

const section = (title: string, lines: string[], empty: string) => `## ${title}\n${lines.length ? lines.map((l) => `- ${l}`).join("\n") : `- ${empty}`}`;

/** Plain report text built only from the records. */
export function snapshotToText(projectName: string, snap: ReportSnapshot, summary?: string): string {
  const head =
    summary?.trim() ||
    `Overall status is ${snap.health.level} (health score ${snap.health.score}/100). ${snap.totals.deliverablesDone} of ${snap.totals.deliverables} deliverables are done and ${snap.totals.evidenceVerified} of ${snap.totals.evidenceTotal} facts in the evidence log are verified.`;
  return [
    `## Summary\n${head}`,
    section("Completed this week", snap.completed, "Nothing marked complete this week."),
    section("Coming up next week", snap.comingUp, "Nothing due next week."),
    section("Overdue", snap.overdue, "Nothing overdue."),
    section("Blockers", snap.blockers, "No open blockers."),
    section("Top risks", snap.risks, "No high risks open."),
    section("Decisions this week", snap.decisions, "No decisions recorded this week."),
    section("Approvals pending", snap.approvalsPending, "No approvals pending."),
    section("Still to confirm (important unknowns)", snap.unknowns, "No important unknowns."),
    section("Key dates (next 30 days)", snap.keyDates, "No key dates in the next 30 days."),
  ].join("\n\n");
}

export function reportTitle(projectName: string, weekStart: string, weekEnd: string) {
  return `${projectName} — week of ${fmtDate(weekStart, "MMM d")}–${fmtDate(weekEnd, "MMM d, yyyy")}`;
}

export async function exportReportPdf(report: ApdReport, projectName: string, preparedBy?: string) {
  const { BrandedPdf, pdfDateStamp } = await import("@/lib/pdf/branded");
  const draft = report.status !== "Approved";
  const pdf = await BrandedPdf.create({
    title: "Weekly Status Report",
    subtitle: draft ? `${projectName} · DRAFT — not yet reviewed` : projectName,
    preparedBy,
  });
  const snap = (report.snapshot || {}) as Partial<ReportSnapshot>;
  if (snap.health && snap.totals) {
    pdf.kpis([
      { label: "Health", value: snap.health.level, sub: `Score ${snap.health.score}/100`, tone: snap.health.level === "On track" ? "good" : snap.health.level === "At risk" ? "warn" : "bad" },
      { label: "Deliverables done", value: `${snap.totals.deliverablesDone} / ${snap.totals.deliverables}` },
      { label: "Facts verified", value: `${snap.totals.evidenceVerified} / ${snap.totals.evidenceTotal}` },
      { label: "Overdue", value: String(snap.overdue?.length || 0), tone: snap.overdue?.length ? "bad" : "default" },
    ]);
  }
  pdf.paragraph(`${report.week_start ? `Week of ${fmtDate(report.week_start)} – ${fmtDate(report.week_end)}` : ""}`, { size: 8.5 });
  for (const block of (report.body || "").split(/\n(?=## )/)) {
    const [first, ...rest] = block.split("\n");
    if (first.startsWith("## ")) pdf.heading(first.slice(3));
    else rest.unshift(first);
    for (const line of rest) {
      if (!line.trim()) continue;
      pdf.paragraph(line.startsWith("- ") ? `•  ${line.slice(2)}` : line);
    }
  }
  pdf.paragraph(
    draft
      ? "Status: DRAFT — not yet reviewed."
      : `Status: Approved${report.approved_by ? ` by ${report.approved_by}` : ""}${report.approved_at ? ` on ${fmtDate(report.approved_at)}` : ""}.`,
    { bold: true, size: 9 }
  );
  if (report.ai_assisted) pdf.paragraph("Parts of this report were drafted with AI assistance and reviewed by the project team.", { size: 8 });
  pdf.paragraph("Powered by DataIsData", { size: 8, bold: true });
  pdf.save(`APD-status-${projectName}-${report.week_start || pdfDateStamp()}`);
}

