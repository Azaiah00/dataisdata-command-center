"use client";

import { insertRow, insertRows, logApd, today, unknownStatus } from "@/lib/apd/data";
import { firstChoice } from "@/lib/apd/settings";
import type { WorkspaceCtx } from "./context";

/** Save accepted suggestions as log items. */
export async function addItems(ctx: WorkspaceCtx, kind: string, rows: { title: string; details?: string | null; owner_name?: string | null; due_date?: string | null; decided_by?: string | null; meeting_id?: string | null }[], source = "ai") {
  if (!rows.length) return;
  await insertRows(
    "item",
    rows.map((r) => ({
      project_id: ctx.b.project.id,
      kind,
      title: r.title,
      details: r.details || null,
      owner_name: r.owner_name || null,
      due_date: r.due_date && /^\d{4}-\d{2}-\d{2}$/.test(r.due_date) ? r.due_date : null,
      decided_by: r.decided_by || null,
      decision_date: kind === "decision" ? today() : null,
      meeting_id: r.meeting_id || null,
      status: firstChoice(ctx.s, "item_status"),
      source,
      created_by: ctx.actor,
    }))
  );
}

/** Save accepted questions as "Unknown" facts in the evidence log. */
export async function addEvidence(ctx: WorkspaceCtx, rows: { claim: string; category?: string | null; importance?: string | null; notes?: string | null; deliverable_id?: string | null }[], origin = "ai") {
  if (!rows.length) return;
  const cats = ctx.s.lists.evidence_category.map((c) => c.value);
  const pri = ctx.s.lists.priority.map((c) => c.value);
  await insertRows(
    "evidence",
    rows.map((r) => ({
      project_id: ctx.b.project.id,
      claim: r.claim,
      category: r.category && cats.includes(r.category) ? r.category : null,
      importance: r.importance && pri.includes(r.importance) ? r.importance : null,
      notes: r.notes || null,
      deliverable_id: r.deliverable_id || null,
      status: unknownStatus(ctx.s),
      origin,
    }))
  );
}

export async function addPhaseWithDeliverables(ctx: WorkspaceCtx, phaseName: string, description: string | null, deliverables: { name: string; description?: string; owner_name?: string; checklist?: string[] }[], offset = 0) {
  let phase = ctx.b.phases.find((p) => p.name.trim().toLowerCase() === phaseName.trim().toLowerCase());
  if (!phase) {
    phase = await insertRow("phase", {
      project_id: ctx.b.project.id,
      name: phaseName,
      description,
      status: firstChoice(ctx.s, "phase_status"),
      sort_order: Math.max(0, ...ctx.b.phases.map((p) => p.sort_order)) + (offset + 1) * 10,
    });
  }
  const base = Math.max(0, ...ctx.b.deliverables.map((d) => d.sort_order)) + (offset + 1) * 1000;
  await insertRows(
    "deliverable",
    deliverables.map((d, i) => ({
      project_id: ctx.b.project.id,
      phase_id: phase!.id,
      name: d.name,
      description: d.description || null,
      owner_name: d.owner_name || null,
      status: firstChoice(ctx.s, "deliverable_status"),
      checklist: (d.checklist || []).map((text) => ({ text, done: false })),
      sort_order: base + i * 10,
    }))
  );
}

export async function log(ctx: WorkspaceCtx, message: string) {
  await logApd(ctx.b.project.id, message, ctx.actor);
}
