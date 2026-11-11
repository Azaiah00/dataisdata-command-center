"use client";

/** APD Programs — data helpers. All reads/writes go through the scoped `supabase` client. */
import { supabase } from "@/lib/supabase";
import { addDays, format, isValid, parseISO, startOfWeek } from "date-fns";
import type {
  ApdProject,
  ApdTemplate,
  ProjectBundle,
  TemplateStructure,
} from "./types";
import type { ApdSettings } from "./types";
import { firstChoice } from "./settings";

export const TABLES = {
  project: "apd_projects",
  key_date: "apd_key_dates",
  phase: "apd_phases",
  deliverable: "apd_deliverables",
  team: "apd_team",
  item: "apd_items",
  meeting: "apd_meetings",
  evidence: "apd_evidence",
  report: "apd_reports",
  pricing: "apd_pricing_notes",
  ai: "apd_ai_runs",
  activity: "apd_activity",
  template: "apd_templates",
} as const;
export type TableKey = keyof typeof TABLES;

export const MIGRATION_FILE = "supabase/2026-11-apd-programs.sql";

export function apdError(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  const e = error as { message?: string; code?: string };
  if (e.code === "PGRST205" || e.code === "42P01" || e.code === "42703" || /does not exist|schema cache/i.test(e.message || "")) {
    return `The APD Programs database update hasn't been run yet. An admin needs to run ${MIGRATION_FILE} in Supabase.`;
  }
  return e.message || fallback;
}

let ready: boolean | null = null;
export async function apdSchemaReady(force = false): Promise<boolean> {
  if (ready !== null && !force) return ready;
  const [a, b] = await Promise.all([
    supabase.from("apd_projects").select("id").limit(1),
    supabase.from("apd_activity").select("id").limit(1),
  ]);
  ready = !a.error && !b.error;
  return ready;
}

/* ------------------------------ generic writes ------------------------------ */

type Row = Record<string, unknown>;

function clean(row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) out[k] = v === "" ? null : v;
  return out;
}

export async function insertRow<T = Row>(table: TableKey, row: Row): Promise<T> {
  const { data, error } = await supabase.from(TABLES[table]).insert(clean(row)).select().single();
  if (error) throw new Error(apdError(error));
  return data as T;
}

export async function insertRows(table: TableKey, rows: Row[]) {
  if (!rows.length) return [];
  const { data, error } = await supabase.from(TABLES[table]).insert(rows.map(clean)).select();
  if (error) throw new Error(apdError(error));
  return data || [];
}

export async function updateRow(table: TableKey, id: string, patch: Row) {
  const withStamp = ["project", "deliverable", "item", "meeting", "evidence", "report", "pricing", "template"].includes(table)
    ? { ...clean(patch), updated_at: new Date().toISOString() }
    : clean(patch);
  const { error } = await supabase.from(TABLES[table]).update(withStamp).eq("id", id);
  if (error) throw new Error(apdError(error));
}

export async function deleteRow(table: TableKey, id: string) {
  const { error } = await supabase.from(TABLES[table]).delete().eq("id", id);
  if (error) throw new Error(apdError(error));
}

/** Save a new order for drag-and-drop lists. */
export async function saveOrder(table: TableKey, ids: string[]) {
  await Promise.all(ids.map((id, i) => supabase.from(TABLES[table]).update({ sort_order: (i + 1) * 10 }).eq("id", id)));
}

export async function logApd(projectId: string | null, message: string, actor: string | null) {
  try {
    await supabase.from("apd_activity").insert({ project_id: projectId, message: message.slice(0, 500), actor_name: actor });
  } catch {
    /* best effort */
  }
}

/* ------------------------------ reads ------------------------------ */

export async function loadBundle(projectId: string): Promise<ProjectBundle | null> {
  const by = (t: string, order = "created_at", asc = true) =>
    supabase.from(t).select("*").eq("project_id", projectId).order(order, { ascending: asc });
  const [p, kd, ph, dl, tm, it, mt, ev, rp, pr, ai, ac] = await Promise.all([
    supabase.from("apd_projects").select("*").eq("id", projectId).maybeSingle(),
    by("apd_key_dates", "sort_order"),
    by("apd_phases", "sort_order"),
    by("apd_deliverables", "sort_order"),
    by("apd_team", "sort_order"),
    by("apd_items", "created_at", false),
    by("apd_meetings", "meeting_date", false),
    by("apd_evidence", "created_at"),
    by("apd_reports", "created_at", false),
    by("apd_pricing_notes", "created_at", false),
    by("apd_ai_runs", "created_at", false),
    supabase.from("apd_activity").select("*").eq("project_id", projectId).order("created_at", { ascending: false }).limit(60),
  ]);
  if (p.error) throw new Error(apdError(p.error));
  if (!p.data) return null;
  const list = <T,>(r: { data: unknown; error: unknown }) => (r.error ? [] : ((r.data as T[]) || []));
  return {
    project: p.data as ApdProject,
    keyDates: list(kd),
    phases: list(ph),
    deliverables: list(dl),
    team: list(tm),
    items: list(it),
    meetings: list(mt),
    evidence: list(ev),
    reports: list(rp),
    // Pricing is a sensitive section: an error (no access) just means an empty list.
    pricing: list(pr),
    aiRuns: list(ai),
    activity: list(ac),
  };
}

/** Lightweight cross-project load for the dashboard and the projects list. */
export async function loadPortfolio(includePricing: boolean) {
  const sel = (t: string) => supabase.from(t).select("*");
  const [p, kd, dl, it, ev, tm, pr] = await Promise.all([
    supabase.from("apd_projects").select("*").order("created_at", { ascending: false }),
    sel("apd_key_dates"),
    sel("apd_deliverables"),
    sel("apd_items"),
    sel("apd_evidence"),
    sel("apd_team"),
    includePricing ? sel("apd_pricing_notes") : Promise.resolve({ data: [], error: null }),
  ]);
  if (p.error) throw new Error(apdError(p.error));
  const projects = (p.data as ApdProject[]) || [];
  const visible = new Set(projects.map((x) => x.id));
  const keep = <T extends { project_id: string }>(r: { data: unknown; error: unknown }) =>
    (r.error ? [] : ((r.data as T[]) || [])).filter((x) => visible.has(x.project_id));
  return {
    projects,
    keyDates: keep<import("./types").ApdKeyDate>(kd),
    deliverables: keep<import("./types").ApdDeliverable>(dl),
    items: keep<import("./types").ApdItem>(it),
    evidence: keep<import("./types").ApdEvidence>(ev),
    team: keep<import("./types").ApdTeamMember>(tm),
    pricing: keep<import("./types").ApdPricingNote>(pr),
  };
}
export type Portfolio = Awaited<ReturnType<typeof loadPortfolio>>;

export async function loadTemplates(includeInactive = true): Promise<ApdTemplate[]> {
  let q = supabase.from("apd_templates").select("*").order("created_at", { ascending: true });
  if (!includeInactive) q = q.eq("active", true);
  const { data, error } = await q;
  if (error) throw new Error(apdError(error));
  return ((data as ApdTemplate[]) || []).map((t) => ({ ...t, structure: normalizeStructure(t.structure) }));
}

export function normalizeStructure(s: Partial<TemplateStructure> | null | undefined): TemplateStructure {
  return {
    phases: Array.isArray(s?.phases) ? s!.phases.map((p) => ({ ...p, deliverables: Array.isArray(p.deliverables) ? p.deliverables.map((d) => ({ ...d, checklist: d.checklist || [] })) : [] })) : [],
    key_dates: Array.isArray(s?.key_dates) ? s!.key_dates : [],
    evidence: Array.isArray(s?.evidence) ? s!.evidence : [],
    items: Array.isArray(s?.items) ? s!.items : [],
    roles: Array.isArray(s?.roles) ? s!.roles : [],
  };
}

/* ------------------------------ create from template ------------------------------ */

export interface NewProjectInput {
  name: string;
  state: string | null;
  agency_name: string | null;
  client_type: string | null;
  apd_type: string | null;
  status: string | null;
  owner_name: string | null;
  start_date: string | null;
  target_date: string | null;
  federal_fiscal_year: string | null;
  account_id: string | null;
  engagement_id: string | null;
  summary: string | null;
  keyDates: { label: string; kind?: string | null; date?: string | null }[];
}

export async function createProjectFromTemplate(input: NewProjectInput, template: ApdTemplate | null, settings: ApdSettings, actor: string | null): Promise<string> {
  const structure = template ? normalizeStructure(template.structure) : normalizeStructure(null);
  const { keyDates, ...fields } = input;
  void keyDates;
  const project = await insertRow<ApdProject>("project", {
    ...fields,
    template_id: template?.id || null,
    current_phase: structure.phases[0]?.name || null,
    created_by: actor,
  });
  const pid = project.id;
  const start = input.start_date ? parseISO(input.start_date) : null;

  // Phases + deliverables, with dates worked out from the start date when one is given.
  let cursor = start;
  const phaseRows = structure.phases.map((ph, i) => {
    const s = cursor;
    const e = s && ph.weeks ? addDays(s, ph.weeks * 7 - 1) : null;
    if (s && ph.weeks) cursor = addDays(s, ph.weeks * 7);
    return {
      project_id: pid,
      name: ph.name,
      description: ph.description || null,
      status: firstChoice(settings, "phase_status"),
      start_date: s ? iso(s) : null,
      end_date: e ? iso(e) : null,
      sort_order: (i + 1) * 10,
    };
  });
  const phases = (await insertRows("phase", phaseRows)) as { id: string; sort_order: number; start_date: string | null }[];
  const delivRows = structure.phases.flatMap((ph, i) => {
    const row = phases.find((p) => p.sort_order === (i + 1) * 10);
    const ps = row?.start_date ? parseISO(row.start_date) : null;
    return ph.deliverables.map((d, j) => ({
      project_id: pid,
      phase_id: row?.id || null,
      name: d.name,
      description: d.description || null,
      owner_name: d.owner_role || null,
      due_date: ps && d.due_week ? iso(addDays(ps, d.due_week * 7 - 1)) : null,
      status: firstChoice(settings, "deliverable_status"),
      checklist: (d.checklist || []).map((text) => ({ text, done: false })),
      requires_approval: !!d.requires_approval,
      sort_order: (i + 1) * 1000 + (j + 1) * 10,
    }));
  });
  await insertRows("deliverable", delivRows);

  await insertRows(
    "key_date",
    input.keyDates
      .filter((k) => k.label.trim())
      .map((k, i) => ({ project_id: pid, label: k.label.trim(), kind: k.kind || null, date: k.date || null, status: firstChoice(settings, "key_date_status"), sort_order: (i + 1) * 10 }))
  );
  await insertRows(
    "evidence",
    structure.evidence.map((e) => ({ project_id: pid, claim: e.claim, category: e.category || null, importance: e.importance || null, status: unknownStatus(settings), origin: "template" }))
  );
  await insertRows(
    "item",
    structure.items.map((it) => ({ project_id: pid, kind: it.kind, title: it.title, details: it.details || null, priority: it.priority || null, status: firstChoice(settings, "item_status"), source: "template", created_by: actor }))
  );
  await logApd(pid, `Project created${template ? ` from template "${template.name}"` : ""}`, actor);
  return pid;
}

/** The first evidence status that isn't a "done" (verified) state — normally "Unknown". */
export function unknownStatus(s: ApdSettings): string {
  const list = s.lists.evidence_status;
  return (list.find((c) => c.value.toLowerCase() === "unknown") || list.find((c) => !c.done) || list[0])?.value || "Unknown";
}
export function verifiedStatus(s: ApdSettings): string {
  return s.lists.evidence_status.find((c) => c.done)?.value || "Verified";
}

/* ------------------------------ dates & money ------------------------------ */

export function iso(d: Date): string {
  return format(d, "yyyy-MM-dd");
}
export function today(): string {
  return iso(new Date());
}
export function parse(d: string | null | undefined): Date | null {
  if (!d) return null;
  const x = parseISO(d);
  return isValid(x) ? x : null;
}
export function fmtDate(d: string | null | undefined, pattern = "MMM d, yyyy"): string {
  const x = parse(d);
  return x ? format(x, pattern) : "—";
}
export function isOverdue(due: string | null | undefined, done: boolean): boolean {
  return !!due && !done && due < today();
}
export function daysUntil(d: string | null | undefined): number | null {
  const x = parse(d);
  if (!x) return null;
  const t = parseISO(today());
  return Math.round((x.getTime() - t.getTime()) / 86400000);
}
export function weekBounds(ref = new Date()) {
  const s = startOfWeek(ref, { weekStartsOn: 1 });
  return { start: iso(s), end: iso(addDays(s, 6)) };
}
export function money(n: number | string | null | undefined): string {
  const v = typeof n === "string" ? Number(n) : n;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(typeof v === "number" && isFinite(v) ? v : 0);
}
