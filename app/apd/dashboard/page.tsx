"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { addDays, format, parseISO } from "date-fns";
import { AlertOctagon, BadgeCheck, CalendarClock, CalendarRange, CheckCircle2, ClipboardList, Eye, EyeOff, FileWarning, LayoutGrid, ShieldQuestion, Wallet } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Button } from "@/components/ui/button";
import { PageTitle, Stat } from "@/components/innovation/ui";
import { ApdNav, ApdSetupNotice, Card, ChoiceBadge, EmptyNote, HealthBadge, Spinner, TONE_DOT, inputClass, useActor } from "@/components/apd/ui";
import { SortableList } from "@/components/apd/SortableList";
import { apdError, daysUntil, fmtDate, isOverdue, iso, loadPortfolio, money, today, type Portfolio } from "@/lib/apd/data";
import { choices, isDone, kindOf, saveApdSection, useApdSettings } from "@/lib/apd/settings";
import { computeHealth } from "@/lib/apd/health";
import type { LayoutEntry, WidgetKey } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

export default function ApdDashboardPage() {
  const s = useApdSettings();
  const actor = useActor();
  const { canSee, isAdmin } = useAccess();
  const showPricing = canSee("apd_pricing");
  const [data, setData] = useState<Portfolio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState("");
  const [editing, setEditing] = useState(false);
  const [layout, setLayout] = useState<LayoutEntry<WidgetKey>[] | null>(null);

  useEffect(() => {
    loadPortfolio(showPricing)
      .then(setData)
      .catch((e) => setError(apdError(e)));
  }, [showPricing]);

  const widgets = layout || s.widgets;

  const v = useMemo(() => {
    if (!data) return null;
    const pick = <T extends { project_id: string }>(rows: T[]) => (projectId ? rows.filter((r) => r.project_id === projectId) : rows);
    const projects = projectId ? data.projects.filter((p) => p.id === projectId) : data.projects;
    const deliverables = pick(data.deliverables);
    const items = pick(data.items);
    const evidence = pick(data.evidence);
    const keyDates = pick(data.keyDates);
    const pricing = pick(data.pricing);
    const t = today();
    const in7 = iso(addDays(new Date(), 7));
    const ago7 = iso(addDays(new Date(), -7));
    const in90 = iso(addDays(new Date(), 90));
    const dDone = (st: string | null) => isDone(s, "deliverable_status", st);
    const iDone = (st: string | null) => isDone(s, "item_status", st);
    const pname = (id: string) => data.projects.find((p) => p.id === id)?.name || "—";
    const active = projects.filter((p) => !isDone(s, "project_status", p.status));

    const dueSoon = [
      ...deliverables.filter((d) => !dDone(d.status) && d.due_date && d.due_date >= t && d.due_date <= in7).map((d) => ({ id: d.id, pid: d.project_id, label: d.name, kind: "Deliverable", date: d.due_date!, owner: d.owner_name })),
      ...items.filter((i) => !iDone(i.status) && i.due_date && i.due_date >= t && i.due_date <= in7).map((i) => ({ id: i.id, pid: i.project_id, label: i.title, kind: kindOf(s, i.kind).singular, date: i.due_date!, owner: i.owner_name })),
    ].sort((a, c) => a.date.localeCompare(c.date));
    const doneRecently = [
      ...deliverables.filter((d) => dDone(d.status) && (d.completed_at || "").slice(0, 10) >= ago7).map((d) => ({ id: d.id, pid: d.project_id, label: d.name, kind: "Deliverable" })),
      ...items.filter((i) => iDone(i.status) && (i.closed_at || "").slice(0, 10) >= ago7).map((i) => ({ id: i.id, pid: i.project_id, label: i.title, kind: kindOf(s, i.kind).singular })),
    ];
    const overdue = [
      ...deliverables.filter((d) => isOverdue(d.due_date, dDone(d.status))).map((d) => ({ id: d.id, pid: d.project_id, label: d.name, date: d.due_date!, owner: d.owner_name })),
      ...items.filter((i) => i.kind !== "risk" && isOverdue(i.due_date, iDone(i.status))).map((i) => ({ id: i.id, pid: i.project_id, label: i.title, date: i.due_date!, owner: i.owner_name })),
    ];
    const milestones = [
      ...keyDates.filter((k) => k.date && k.date >= iso(addDays(new Date(), -14)) && k.date <= in90).map((k) => ({ id: k.id, pid: k.project_id, label: k.label, date: k.date!, kind: k.kind || "Key date", done: isDone(s, "key_date_status", k.status), status: k.status })),
      ...deliverables.filter((d) => d.due_date && d.due_date >= t && d.due_date <= in90 && d.requires_approval && !dDone(d.status)).map((d) => ({ id: d.id, pid: d.project_id, label: d.name, date: d.due_date!, kind: "Deliverable (approval)", done: false, status: d.status })),
    ].sort((a, c) => a.date.localeCompare(c.date));

    const people = new Map<string, { owner: number; items: number; overdue: number }>();
    const bump = (n: string | null, k: "owner" | "items", late: boolean) => {
      if (!n) return;
      const r = people.get(n) || { owner: 0, items: 0, overdue: 0 };
      r[k] += 1;
      if (late) r.overdue += 1;
      people.set(n, r);
    };
    deliverables.filter((d) => !dDone(d.status)).forEach((d) => bump(d.owner_name, "owner", isOverdue(d.due_date, false)));
    items.filter((i) => !iDone(i.status)).forEach((i) => bump(i.owner_name, "items", isOverdue(i.due_date, false)));
    const workload = Array.from(people.entries())
      .map(([name, r]) => ({ name, ...r }))
      .sort((a, c) => c.owner + c.items - (a.owner + a.items));

    const health = projects.map((p) => ({
      p,
      h: computeHealth(s, p, deliverables.filter((d) => d.project_id === p.id), items.filter((i) => i.project_id === p.id), evidence.filter((e) => e.project_id === p.id), keyDates.filter((k) => k.project_id === p.id)),
      done: deliverables.filter((d) => d.project_id === p.id && dDone(d.status)).length,
      total: deliverables.filter((d) => d.project_id === p.id).length,
    }));

    return {
      projects,
      active,
      pname,
      dueSoon,
      doneRecently,
      overdue,
      milestones,
      workload,
      health,
      blockers: items.filter((i) => i.kind === "blocker" && !iDone(i.status)),
      approvals: items.filter((i) => i.kind === "approval" && !iDone(i.status)),
      decisions: items.filter((i) => i.kind === "decision" && (i.decision_date || i.created_at).slice(0, 10) >= iso(addDays(new Date(), -14))),
      evidence,
      pricing,
    };
  }, [data, projectId, s]);

  async function saveLayout() {
    if (!layout) return setEditing(false);
    try {
      await saveApdSection("widgets", layout, actor);
      toast.success("Dashboard layout saved for everyone.");
      setEditing(false);
      setLayout(null);
    } catch (e) {
      toast.error(apdError(e));
    }
  }

  const P = ({ id }: { id: string }) =>
    projectId ? null : (
      <Link href={`/apd/${id}`} className="text-xs font-semibold text-primary hover:underline">
        {v?.pname(id)}
      </Link>
    );

  const render = (key: WidgetKey) => {
    if (!v) return null;
    switch (key) {
      case "kpis":
        return (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <Stat label="Active projects" value={v.active.length} sub={`${v.projects.length} in total`} icon={ClipboardList} />
            <Stat label="Due next 7 days" value={v.dueSoon.length} sub="Deliverables and log items" icon={CalendarClock} />
            <Stat label="Overdue" value={v.overdue.length} tone={v.overdue.length ? "warn" : "ok"} sub={v.overdue.length ? "Needs attention" : "Nothing overdue"} icon={FileWarning} />
            <Stat label={`Open ${kindOf(s, "blocker").label.toLowerCase()}`} value={v.blockers.length} tone={v.blockers.length ? "warn" : "ok"} icon={AlertOctagon} />
            <Stat label="Facts to verify" value={v.evidence.filter((e) => !isDone(s, "evidence_status", e.status)).length} sub={`${v.evidence.filter((e) => isDone(s, "evidence_status", e.status)).length} verified`} icon={ShieldQuestion} />
            <Stat label={`${kindOf(s, "approval").label} pending`} value={v.approvals.length} icon={BadgeCheck} />
          </div>
        );
      case "health":
        return (
          <Card title="Project health" subtitle="Automatic score from overdue work, blockers, risks, unverified facts and missed dates.">
            {v.health.length === 0 ? (
              <EmptyNote>No projects.</EmptyNote>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="py-2 pr-3">Project</th>
                      <th className="py-2 pr-3">Health</th>
                      <th className="py-2 pr-3">Why</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Deliverables</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.health.map(({ p, h, done, total }) => (
                      <tr key={p.id} className="border-t border-border align-top">
                        <td className="py-2 pr-3">
                          <Link href={`/apd/${p.id}`} className="font-semibold text-[#1e2c40] hover:underline">
                            {p.name}
                          </Link>
                          <span className="block text-xs text-muted-foreground">{[p.state, p.apd_type].filter(Boolean).join(" · ")}</span>
                        </td>
                        <td className="py-2 pr-3">
                          <HealthBadge level={h.level} score={h.score} />
                        </td>
                        <td className="py-2 pr-3 text-xs text-muted-foreground">{h.reasons.slice(0, 3).join(" · ")}</td>
                        <td className="py-2 pr-3">
                          <ChoiceBadge s={s} list="project_status" value={p.status} />
                        </td>
                        <td className="py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                              <div className="h-full rounded-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                            </div>
                            <span className="text-xs">
                              {done}/{total}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        );
      case "due":
        return (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Done in the last 7 days">
              {v.doneRecently.length === 0 ? (
                <EmptyNote>Nothing marked done this week.</EmptyNote>
              ) : (
                <ul className="space-y-2 text-sm">
                  {v.doneRecently.map((x) => (
                    <li key={x.id} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {x.label} <span className="text-xs text-muted-foreground">· {x.kind}</span> <P id={x.pid} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Due in the next 7 days">
              {v.dueSoon.length === 0 ? (
                <EmptyNote>Nothing due.</EmptyNote>
              ) : (
                <ul className="space-y-2 text-sm">
                  {v.dueSoon.map((x) => (
                    <li key={x.id}>
                      <span className="font-medium">{x.label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {fmtDate(x.date, "EEE MMM d")} · {x.kind} · {x.owner || "No owner"} <P id={x.pid} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Overdue">
              {v.overdue.length === 0 ? (
                <EmptyNote>Nothing overdue.</EmptyNote>
              ) : (
                <ul className="space-y-2 text-sm">
                  {v.overdue.map((x) => (
                    <li key={x.id}>
                      <span className="font-medium">{x.label}</span>
                      <span className="block text-xs font-semibold text-red-600">
                        was due {fmtDate(x.date, "MMM d")} · {x.owner || "No owner"} <P id={x.pid} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        );
      case "milestones": {
        const groups = new Map<string, typeof v.milestones>();
        v.milestones.forEach((m) => {
          const k = format(parseISO(m.date), "MMMM yyyy");
          groups.set(k, [...(groups.get(k) || []), m]);
        });
        return (
          <Card title="Milestones & key dates" subtitle="Last 2 weeks to the next 90 days, including deliverables that need approval.">
            {v.milestones.length === 0 ? (
              <EmptyNote>No dates in this window. Add key dates on each project.</EmptyNote>
            ) : (
              <div className="grid gap-4">
                {Array.from(groups.entries()).map(([month, list]) => (
                  <div key={month}>
                    <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">{month}</p>
                    <ol className="relative grid gap-2 border-l-2 border-border pl-4">
                      {list.map((m) => {
                        const n = daysUntil(m.date) ?? 0;
                        const late = !m.done && n < 0;
                        return (
                          <li key={m.id} className="relative text-sm">
                            <span className={cn("absolute -left-[1.42rem] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white", m.done ? "bg-emerald-500" : late ? "bg-red-500" : "bg-primary")} />
                            <span className="font-semibold">{fmtDate(m.date, "EEE MMM d")}</span> — {m.label}
                            <span className={cn("block text-xs", late ? "font-semibold text-red-600" : "text-muted-foreground")}>
                              {m.kind}
                              {m.status ? ` · ${m.status}` : ""}
                              {!m.done && (n >= 0 ? ` · in ${n} days` : ` · ${-n} days ago`)} <P id={m.pid} />
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      }
      case "workload": {
        const max = Math.max(1, ...v.workload.map((w) => w.owner + w.items));
        return (
          <Card title="Workload by person" subtitle="Open deliverables (dark) and open log items (light). Red number = overdue.">
            {v.workload.length === 0 ? (
              <EmptyNote>Assign owners to see workload.</EmptyNote>
            ) : (
              <div className="grid gap-2">
                {v.workload.map((w) => (
                  <div key={w.name} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 text-sm">
                    <span className="truncate font-medium" title={w.name}>
                      {w.name}
                    </span>
                    <div className="flex h-3 overflow-hidden rounded-full bg-muted" title={`${w.owner} deliverables, ${w.items} log items`}>
                      <div className="h-full bg-primary" style={{ width: `${(w.owner / max) * 100}%` }} />
                      <div className="h-full bg-primary/35" style={{ width: `${(w.items / max) * 100}%` }} />
                    </div>
                    <span className="text-right text-xs">
                      {w.owner + w.items}
                      {w.overdue > 0 && <span className="ml-1 font-semibold text-red-600">({w.overdue})</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      }
      case "blockers":
        return (
          <Card title={`Open ${kindOf(s, "blocker").label.toLowerCase()}`}>
            {v.blockers.length === 0 ? (
              <EmptyNote>Nothing blocked.</EmptyNote>
            ) : (
              <ul className="space-y-2 text-sm">
                {v.blockers.map((x) => (
                  <li key={x.id} className="flex gap-2">
                    <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>
                      <span className="font-medium">{x.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {x.owner_name || "No owner"}
                        {x.due_date ? ` · due ${fmtDate(x.due_date, "MMM d")}` : ""} <P id={x.project_id} />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      case "evidence": {
        const statuses = choices(s, "evidence_status");
        const per = (projectId ? v.projects : v.projects.filter((p) => v.evidence.some((e) => e.project_id === p.id))).map((p) => ({
          p,
          counts: statuses.map((c) => ({ c, n: v.evidence.filter((e) => e.project_id === p.id && e.status === c.value).length })),
          total: v.evidence.filter((e) => e.project_id === p.id).length,
        }));
        return (
          <Card title="Verified vs unknown" subtitle="Evidence log status by project.">
            <div className="mb-3 flex flex-wrap gap-3 text-xs">
              {statuses.map((c) => (
                <span key={c.value} className="inline-flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full", TONE_DOT[c.tone || "gray"])} /> {c.value}
                </span>
              ))}
            </div>
            {per.length === 0 ? (
              <EmptyNote>No evidence logged yet.</EmptyNote>
            ) : (
              <div className="grid gap-3">
                {per.map(({ p, counts, total }) => (
                  <div key={p.id} className="grid gap-1">
                    <div className="flex justify-between text-sm">
                      <Link href={`/apd/${p.id}?tab=evidence`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      <span className="text-xs text-muted-foreground">{total} facts</span>
                    </div>
                    <div className="flex h-3 overflow-hidden rounded-full bg-muted">
                      {counts.map(({ c, n }) => (n ? <div key={c.value} className={TONE_DOT[c.tone || "gray"]} style={{ width: `${(n / Math.max(1, total)) * 100}%` }} title={`${c.value}: ${n}`} /> : null))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      }
      case "decisions":
        return (
          <Card title={`${kindOf(s, "decision").label} — last 14 days`}>
            {v.decisions.length === 0 ? (
              <EmptyNote>No recent decisions.</EmptyNote>
            ) : (
              <ul className="space-y-2 text-sm">
                {v.decisions.map((d) => (
                  <li key={d.id}>
                    <span className="font-medium">{d.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[d.decided_by, fmtDate(d.decision_date || d.created_at, "MMM d")].filter(Boolean).join(" · ")} <P id={d.project_id} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      case "pricing": {
        if (!showPricing) return null;
        const st = choices(s, "pricing_status").map((c) => ({ c, total: v.pricing.filter((n) => n.status === c.value).reduce((t, n) => t + (Number(n.amount) || 0), 0) }));
        const upcoming = v.pricing.filter((n) => n.due_date && n.due_date >= today() && !isDone(s, "pricing_status", n.status)).sort((a, c) => (a.due_date || "").localeCompare(c.due_date || "")).slice(0, 6);
        return (
          <Card title={<span className="flex items-center gap-1.5"><Wallet className="h-4 w-4" /> Pricing & payments</span>} subtitle="Sums of the amounts entered in pricing notes." action={<Link href="/apd/pricing" className="text-sm font-semibold text-primary">Open</Link>}>
            <div className="grid gap-2 sm:grid-cols-5">
              {st.map(({ c, total }) => (
                <div key={c.value} className="rounded-2xl bg-muted/60 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{c.value}</p>
                  <p className="font-bold">{money(total)}</p>
                </div>
              ))}
            </div>
            {upcoming.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {upcoming.map((n) => (
                  <li key={n.id} className="flex justify-between gap-2">
                    <span>
                      {fmtDate(n.due_date, "MMM d")} — {n.title} <P id={n.project_id} />
                    </span>
                    <span className="font-semibold">{n.amount !== null ? money(n.amount) : "—"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      }
    }
  };

  // Lay out widgets: full-width ones on their own row, small ones paired.
  const half: WidgetKey[] = ["workload", "blockers", "evidence", "decisions"];
  const visible = widgets.filter((w) => !w.hidden && (w.key !== "pricing" || showPricing));
  const rows: WidgetKey[][] = [];
  visible.forEach((w) => {
    const last = rows[rows.length - 1];
    if (half.includes(w.key) && last && last.length === 1 && half.includes(last[0])) last.push(w.key);
    else rows.push([w.key]);
  });

  return (
    <div className="space-y-6">
      <ApdNav />
      <div data-tour="apd-dash">
      <PageTitle
        title="APD Dashboard"
        subtitle={`Weekly view across APD projects · week of ${fmtDate(iso(addDays(new Date(), -((new Date().getDay() + 6) % 7))), "MMM d")}`}
        actions={
          <>
            <select className={inputClass + " h-10 w-auto"} value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
              <option value="">All projects</option>
              {data?.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {isAdmin && (
              <Button variant="outline" className="h-10" onClick={() => (editing ? saveLayout() : (setLayout(s.widgets), setEditing(true)))}>
                <LayoutGrid className="h-4 w-4" /> {editing ? "Save layout" : "Arrange"}
              </Button>
            )}
          </>
        }
      />
      </div>
      <ApdSetupNotice />
      {editing && layout && (
        <Card title="Arrange the dashboard" subtitle="Drag to reorder, tap the eye to show or hide. Saved for everyone." action={<Button variant="ghost" size="sm" onClick={() => (setEditing(false), setLayout(null))}>Cancel</Button>}>
          <SortableList
            items={layout}
            getId={(w) => w.key}
            onReorder={setLayout}
            render={(w, handle) => (
              <div className={cn("flex items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-border", w.hidden && "opacity-50")}>
                {handle}
                <span className="flex-1 text-sm font-medium">{w.label}</span>
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={w.hidden ? "Show" : "Hide"} onClick={() => setLayout((l) => (l || []).map((x) => (x.key === w.key ? { ...x, hidden: !x.hidden } : x)))}>
                  {w.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            )}
          />
        </Card>
      )}
      {error ? (
        <EmptyNote>{error}</EmptyNote>
      ) : !v ? (
        <Spinner />
      ) : v.projects.length === 0 ? (
        <EmptyNote>
          No APD projects yet. <Link href="/apd/new" className="font-semibold text-primary underline">Create one</Link>.
        </EmptyNote>
      ) : (
        rows.map((r) => (
          <div key={r.join("-")} className={cn("grid gap-6", r.length === 2 && "lg:grid-cols-2")}>
            {r.map((k) => (
              <div key={k} className="min-w-0">
                {render(k)}
              </div>
            ))}
          </div>
        ))
      )}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarRange className="h-3.5 w-3.5" /> Weekly status reports are drafted on each project&apos;s “Weekly reports” tab.
      </p>
    </div>
  );
}
