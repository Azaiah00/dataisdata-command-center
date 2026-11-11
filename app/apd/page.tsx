"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, Plus, Search } from "lucide-react";
import { Can, useAccess } from "@/components/auth/AccessProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle } from "@/components/innovation/ui";
import { ApdNav, ApdSetupNotice, ChoiceBadge, EmptyNote, HealthBadge, Spinner, inputClass } from "@/components/apd/ui";
import { apdError, daysUntil, fmtDate, isOverdue, loadPortfolio, type Portfolio } from "@/lib/apd/data";
import { choices, isDone, useApdSettings } from "@/lib/apd/settings";
import { computeHealth } from "@/lib/apd/health";

export default function ApdProjectsPage() {
  const s = useApdSettings();
  const { canSee } = useAccess();
  const [data, setData] = useState<Portfolio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    loadPortfolio(false)
      .then(setData)
      .catch((e) => setError(apdError(e)));
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    return data.projects
      .filter((p) => !status || p.status === status)
      .filter((p) => !q || [p.name, p.code, p.state, p.agency_name, p.apd_type, p.owner_name].join(" ").toLowerCase().includes(q.toLowerCase()))
      .map((p) => {
        const dl = data.deliverables.filter((d) => d.project_id === p.id);
        const it = data.items.filter((i) => i.project_id === p.id);
        const ev = data.evidence.filter((e) => e.project_id === p.id);
        const kd = data.keyDates.filter((k) => k.project_id === p.id);
        const health = computeHealth(s, p, dl, it, ev, kd);
        const next = kd
          .filter((k) => k.date && !isDone(s, "key_date_status", k.status) && (daysUntil(k.date) ?? -1) >= 0)
          .sort((a, b) => (a.date || "").localeCompare(b.date || ""))[0];
        return {
          p,
          health,
          done: dl.filter((d) => isDone(s, "deliverable_status", d.status)).length,
          total: dl.length,
          overdue: dl.filter((d) => isOverdue(d.due_date, isDone(s, "deliverable_status", d.status))).length,
          unknown: ev.filter((e) => !isDone(s, "evidence_status", e.status)).length,
          next,
        };
      });
  }, [data, s, q, status]);

  return (
    <div className="space-y-6">
      <ApdNav />
      <PageTitle
        title="APD Projects"
        subtitle="Every Medicaid APD project in one place — phases, deliverables, responsibilities, logs, evidence and weekly reporting. Start each new project from a reusable template."
        actions={
          <Can module="apd_projects" action="create">
            <Link href="/apd/new">
              <Button className="h-10">
                <Plus className="h-4 w-4" /> New APD project
              </Button>
            </Link>
          </Can>
        }
      />
      <ApdSetupNotice />
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-10 rounded-xl bg-white pl-9" placeholder="Search projects, states, agencies…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={inputClass + " sm:w-56"} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {choices(s, "project_status").map((c) => (
            <option key={c.value}>{c.value}</option>
          ))}
        </select>
      </div>
      {error ? (
        <EmptyNote>{error}</EmptyNote>
      ) : !data ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <EmptyNote>{data.projects.length ? "No projects match." : "No APD projects yet. Create one with “New APD project”."}</EmptyNote>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ p, health, done, total, overdue, unknown, next }) => (
            <Link
              key={p.id}
              href={`/apd/${p.id}`}
              className="grid content-start gap-3 rounded-3xl bg-white p-5 shadow-md transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  {[p.state, p.agency_name].filter(Boolean).join(" · ") || "State not set"}
                </p>
                <HealthBadge level={health.level} score={health.score} />
              </div>
              <div>
                <p className="text-lg font-bold leading-snug text-[#1e2c40]">{p.name}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{p.apd_type || "APD type not set"}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <ChoiceBadge s={s} list="project_status" value={p.status} />
                {p.current_phase && <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold ring-1 ring-border">{p.current_phase}</span>}
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
                <span>
                  {done}/{total} deliverables
                </span>
                {overdue > 0 && <span className="text-red-600">{overdue} overdue</span>}
                <span className={unknown ? "text-amber-700" : ""}>{unknown} to verify</span>
              </div>
              {next && (
                <p className="flex items-center gap-1.5 text-xs text-[#1e2c40]">
                  <CalendarClock className="h-3.5 w-3.5 text-primary" /> Next: {next.label} · {fmtDate(next.date)}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
      {!canSee("apd_dashboard") ? null : (
        <p className="text-xs text-muted-foreground">
          Looking for the weekly view across projects? Open the <Link href="/apd/dashboard" className="font-semibold text-primary underline">APD Dashboard</Link>.
        </p>
      )}
    </div>
  );
}
