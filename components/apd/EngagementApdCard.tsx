"use client";

/**
 * Shown on an engagement whose Engagement Type is "APD Project": the way into APD Programs.
 * Lists the APD projects linked to this engagement and opens APD Projects, the APD Dashboard and
 * APD Templates (the APD pages are not in the sidebar — they are reached from here).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileStack, LayoutDashboard, LayoutTemplate, Plus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAccess } from "@/components/auth/AccessProvider";
import { supabase } from "@/lib/supabase";
import { apdSchemaReady, fmtDate, MIGRATION_FILE } from "@/lib/apd/data";
import { useApdSettings } from "@/lib/apd/settings";
import { ChoiceBadge } from "./ui";
import type { ApdProject } from "@/lib/apd/types";

export function EngagementApdCard({ engagementId, accountId }: { engagementId: string; accountId: string | null }) {
  const s = useApdSettings();
  const { can, canSee } = useAccess();
  const [projects, setProjects] = useState<ApdProject[] | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    apdSchemaReady().then((ok) => {
      if (!alive) return;
      setReady(ok);
      if (!ok) return;
      supabase
        .from("apd_projects")
        .select("*")
        .eq("engagement_id", engagementId)
        .order("created_at", { ascending: false })
        .then(({ data }) => alive && setProjects((data as ApdProject[]) || []));
    });
    return () => {
      alive = false;
    };
  }, [engagementId]);

  if (!canSee("apd_projects") && !canSee("apd_dashboard") && !canSee("apd_templates")) return null;

  const newHref = `/apd/new?engagement=${engagementId}${accountId ? `&account=${accountId}` : ""}`;
  const one = projects && projects.length === 1 ? projects[0] : null;

  return (
    <Card className="border-none shadow-sm" data-tour="eng-apd">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-secondary p-2">
            <FileStack className="h-5 w-5 text-primary" />
          </div>
          <div>
            <CardTitle className="text-lg font-bold text-[#1e2c40]">APD Programs</CardTitle>
            <CardDescription>Medicaid APD project workspace for this engagement</CardDescription>
          </div>
        </div>
        {ready && can("apd_projects", "create") && (
          <Link href={newHref}>
            <Button size="sm">
              <Plus className="h-4 w-4" /> New APD project
            </Button>
          </Link>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {ready === false ? (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            APD Programs needs its one-time database update ({MIGRATION_FILE}).
          </p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-3">
              {canSee("apd_projects") && (
                <Link href={one ? `/apd/${one.id}` : "/apd"} className="group flex items-center gap-3 rounded-2xl p-3 ring-1 ring-border transition hover:bg-muted/50">
                  <FileStack className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1e2c40]">APD Projects</span>
                    <span className="block text-xs text-muted-foreground">Phases, deliverables, logs, evidence, reports</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
                </Link>
              )}
              {canSee("apd_dashboard") && (
                <Link href={one ? `/apd/dashboard?project=${one.id}` : "/apd/dashboard"} className="group flex items-center gap-3 rounded-2xl p-3 ring-1 ring-border transition hover:bg-muted/50">
                  <LayoutDashboard className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1e2c40]">APD Dashboard</span>
                    <span className="block text-xs text-muted-foreground">Weekly view, milestones, workload, health</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
                </Link>
              )}
              {canSee("apd_templates") && (
                <Link href="/apd/templates" className="group flex items-center gap-3 rounded-2xl p-3 ring-1 ring-border transition hover:bg-muted/50">
                  <LayoutTemplate className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1e2c40]">APD Templates</span>
                    <span className="block text-xs text-muted-foreground">Reusable phases, deliverables, checklists</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
                </Link>
              )}
            </div>
            {canSee("apd_projects") && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">Projects on this engagement</p>
                {projects === null ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : projects.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
                    No APD project yet. Use “New APD project” to start one from a template.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {projects.map((p) => (
                      <li key={p.id}>
                        <Link href={`/apd/${p.id}`} className="flex flex-wrap items-center gap-2 py-2 hover:underline">
                          <span className="font-semibold text-[#1e2c40]">{p.name}</span>
                          <ChoiceBadge s={s} list="project_status" value={p.status} />
                          <span className="text-xs text-muted-foreground">
                            {[p.apd_type, p.current_phase, p.target_date ? `target ${fmtDate(p.target_date)}` : null].filter(Boolean).join(" · ")}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
