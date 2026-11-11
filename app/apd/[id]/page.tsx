"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, LayoutTemplate, Pencil, Trash2 } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Button } from "@/components/ui/button";
import { ApdNav, ApdSetupNotice, ChoiceBadge, EmptyNote, HealthBadge, Spinner, useActor } from "@/components/apd/ui";
import { RecordDialog } from "@/components/apd/RecordDialog";
import { fieldsFor, type WorkspaceCtx } from "@/components/apd/workspace/context";
import { OverviewTab } from "@/components/apd/workspace/OverviewTab";
import { PlanTab } from "@/components/apd/workspace/PlanTab";
import { TeamTab } from "@/components/apd/workspace/TeamTab";
import { LogsTab } from "@/components/apd/workspace/LogsTab";
import { MeetingsTab } from "@/components/apd/workspace/MeetingsTab";
import { EvidenceTab } from "@/components/apd/workspace/EvidenceTab";
import { ReportsTab } from "@/components/apd/workspace/ReportsTab";
import { AiHistoryTab } from "@/components/apd/workspace/AiHistoryTab";
import { supabase } from "@/lib/supabase";
import { apdError, deleteRow, insertRow, loadBundle, logApd, parse, updateRow } from "@/lib/apd/data";
import { isDone, useApdSettings } from "@/lib/apd/settings";
import { computeHealth } from "@/lib/apd/health";
import type { ApdTemplate, ProjectBundle, TabKey, TemplateStructure } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

export default function ApdProjectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const s = useApdSettings();
  const actor = useActor();
  const { can } = useAccess();
  const [b, setB] = useState<ProjectBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<string>(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("tab") || ""));
  const [editOpen, setEditOpen] = useState(false);
  const [accounts, setAccounts] = useState<{ value: string; label: string }[]>([]);
  const [engagements, setEngagements] = useState<{ value: string; label: string }[]>([]);

  const reload = useCallback(async () => {
    try {
      const next = await loadBundle(id);
      if (!next) setError("This project doesn't exist or you don't have access to it.");
      setB(next);
    } catch (e) {
      setError(apdError(e));
    }
  }, [id]);

  useEffect(() => {
    loadBundle(id)
      .then((next) => {
        if (!next) setError("This project doesn't exist or you don't have access to it.");
        setB(next);
      })
      .catch((e) => setError(apdError(e)));
    supabase.from("accounts").select("id, name").order("name").then(({ data }) => setAccounts(((data as { id: string; name: string }[]) || []).map((a) => ({ value: a.id, label: a.name }))));
    supabase.from("engagements").select("id, name").order("name").then(({ data }) => setEngagements(((data as { id: string; name: string }[]) || []).map((a) => ({ value: a.id, label: a.name }))));
  }, [id]);

  const tabs = useMemo(() => s.tabs.filter((t) => !t.hidden), [s.tabs]);
  const active = (tabs.find((t) => t.key === tab) || tabs[0])?.key as TabKey | undefined;

  const openTab = useCallback(
    (key: string) => {
      setTab(key);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", key);
      window.history.replaceState(null, "", url.toString());
    },
    []
  );

  if (error) {
    return (
      <div className="space-y-6">
        <ApdNav />
        <ApdSetupNotice />
        <EmptyNote>{error}</EmptyNote>
      </div>
    );
  }
  if (!b) return <Spinner />;

  const p = b.project;
  const health = computeHealth(s, p, b.deliverables, b.items, b.evidence, b.keyDates);
  const people = Array.from(new Set([...b.team.map((t) => t.person_name), p.owner_name || "", actor || ""].filter(Boolean))).sort();
  const ctx: WorkspaceCtx = {
    s,
    b,
    reload,
    actor,
    canCreate: can("apd_projects", "create") || can("apd_projects", "edit"),
    canEdit: can("apd_projects", "edit"),
    canDelete: can("apd_projects", "delete"),
    people,
    openTab,
    refs: {
      phases: b.phases.map((x) => ({ value: x.id, label: x.name })),
      phaseNames: b.phases.map((x) => ({ value: x.name, label: x.name })),
      deliverables: b.deliverables.map((x) => ({ value: x.id, label: x.name })),
      accounts,
      engagements,
    },
  };
  const done = b.deliverables.filter((d) => isDone(s, "deliverable_status", d.status)).length;

  async function saveAsTemplate() {
    if (!b) return;
    const name = window.prompt("Template name", `${p.name} (template)`);
    if (!name?.trim()) return;
    const roleOf = (person: string | null) => b.team.find((t) => t.person_name === person)?.role || person || undefined;
    const weeksBetween = (a: string | null, c: string | null) => {
      const x = parse(a);
      const y = parse(c);
      return x && y ? Math.max(1, Math.round((y.getTime() - x.getTime()) / (7 * 86400000)) + 1) : null;
    };
    const structure: TemplateStructure = {
      roles: Array.from(new Set(b.team.map((t) => t.role).filter((r): r is string => !!r))),
      phases: b.phases.map((ph) => ({
        id: ph.id,
        name: ph.name,
        description: ph.description || undefined,
        weeks: weeksBetween(ph.start_date, ph.end_date),
        deliverables: b.deliverables
          .filter((d) => d.phase_id === ph.id)
          .map((d) => ({
            id: d.id,
            name: d.name,
            description: d.description || undefined,
            owner_role: roleOf(d.owner_name),
            due_week: weeksBetween(ph.start_date, d.due_date),
            requires_approval: d.requires_approval,
            checklist: (d.checklist || []).map((c) => c.text),
          })),
      })),
      key_dates: b.keyDates.map((k) => ({ label: k.label, kind: k.kind || undefined })),
      evidence: b.evidence.map((e) => ({ claim: e.claim, category: e.category || undefined, importance: e.importance || undefined })),
      items: b.items.filter((i) => i.kind === "risk" || i.kind === "dependency").map((i) => ({ kind: i.kind, title: i.title, details: i.details || undefined, priority: i.priority || undefined })),
    };
    try {
      const t = await insertRow<ApdTemplate>("template", { name: name.trim(), description: `Saved from project "${p.name}".`, state: p.state, apd_type: p.apd_type, structure, created_by: actor });
      toast.success("Saved as a template.", { action: { label: "Open", onClick: () => router.push(`/apd/templates/${t.id}`) } });
    } catch (e) {
      toast.error(apdError(e));
    }
  }

  async function deleteProject() {
    if (!window.confirm(`Delete "${p.name}" and everything in it (deliverables, logs, evidence, meetings, reports)? This can't be undone.`)) return;
    try {
      await deleteRow("project", p.id);
      toast.success("Project deleted.");
      router.push("/apd");
    } catch (e) {
      toast.error(apdError(e));
    }
  }

  return (
    <div className="space-y-6">
      <ApdNav />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 print:hidden">
        {p.engagement_id && (
          <Link href={`/engagements/${p.engagement_id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
            <ArrowLeft className="h-4 w-4" /> Engagement{engagements.find((e) => e.value === p.engagement_id) ? `: ${engagements.find((e) => e.value === p.engagement_id)!.label}` : ""}
          </Link>
        )}
        <Link href="/apd" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          {!p.engagement_id && <ArrowLeft className="h-4 w-4" />} All APD projects
        </Link>
      </div>
      <header className="rounded-3xl bg-white p-5 shadow-md sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              {[p.state, p.agency_name, p.client_type, p.code].filter(Boolean).join(" · ") || "APD project"}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#1e2c40]">{p.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <HealthBadge level={health.level} score={health.score} />
              <ChoiceBadge s={s} list="project_status" value={p.status} />
              {p.apd_type ? <ChoiceBadge s={s} list="apd_type" value={p.apd_type} /> : <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">APD type not set</span>}
              {p.current_phase && <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold ring-1 ring-border">Phase: {p.current_phase}</span>}
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold ring-1 ring-border">
                {done}/{b.deliverables.length} deliverables
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 print:hidden">
            {ctx.canEdit && (
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" /> Edit details
              </Button>
            )}
            {can("apd_templates", "create") && (
              <Button variant="outline" onClick={saveAsTemplate} data-tour="apd-save-template">
                <LayoutTemplate className="h-4 w-4" /> Save as template
              </Button>
            )}
            {ctx.canDelete && (
              <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={deleteProject}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 print:hidden" role="tablist" aria-label="Project sections">
        {tabs.map((t) => {
          const count =
            t.key === "logs"
              ? b.items.filter((i) => !isDone(s, "item_status", i.status)).length
              : t.key === "evidence"
                ? b.evidence.filter((e) => !isDone(s, "evidence_status", e.status)).length
                : t.key === "meetings"
                  ? b.meetings.length
                  : null;
          return (
            <button
              key={t.key}
              data-tour={`apd-tab-${t.key}`}
              role="tab"
              aria-selected={active === t.key}
              onClick={() => openTab(t.key)}
              className={cn(
                "whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors",
                active === t.key ? "bg-primary text-white shadow" : "bg-white text-[#1e2c40] ring-1 ring-border hover:bg-muted"
              )}
            >
              {t.label}
              {count ? <span className={cn("ml-1.5 rounded-full px-1.5 text-xs", active === t.key ? "bg-white/20" : "bg-muted")}>{count}</span> : null}
            </button>
          );
        })}
      </div>

      {active === "overview" && <OverviewTab ctx={ctx} health={health} />}
      {active === "plan" && <PlanTab ctx={ctx} />}
      {active === "team" && <TeamTab ctx={ctx} />}
      {active === "logs" && <LogsTab ctx={ctx} />}
      {active === "meetings" && <MeetingsTab ctx={ctx} />}
      {active === "evidence" && <EvidenceTab ctx={ctx} />}
      {active === "reports" && <ReportsTab ctx={ctx} />}
      {active === "ai" && <AiHistoryTab ctx={ctx} />}

      <RecordDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        title="Edit project details"
        fields={fieldsFor(s, "project")}
        initial={p as unknown as Record<string, unknown>}
        settings={s}
        refs={ctx.refs}
        people={people}
        onSave={async (core, custom) => {
          await updateRow("project", p.id, { ...core, custom });
          await logApd(p.id, "Project details updated", actor);
          await reload();
          toast.success("Saved.");
        }}
      />
    </div>
  );
}
