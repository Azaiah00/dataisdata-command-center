"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Plus, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, ChoiceBadge, EmptyNote, TONE_DOT, ToneBadge, inputClass } from "../ui";
import { RecordDialog, formatCustom } from "../RecordDialog";
import { fieldsFor, tableCustomFields, type WorkspaceCtx } from "./context";
import { log } from "./apply";
import { deleteRow, fmtDate, insertRow, isOverdue, unknownStatus, updateRow, verifiedStatus } from "@/lib/apd/data";
import { choices, isDone } from "@/lib/apd/settings";
import type { ApdEvidence } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

export function evidencePatch(ctx: WorkspaceCtx, e: Pick<ApdEvidence, "status" | "verified_at" | "verified_by">, status: string) {
  const done = isDone(ctx.s, "evidence_status", status);
  const was = isDone(ctx.s, "evidence_status", e.status);
  return { status, verified_at: done ? (was ? e.verified_at : new Date().toISOString()) : null, verified_by: done ? (was ? e.verified_by : ctx.actor) : null };
}

export function EvidenceTab({ ctx }: { ctx: WorkspaceCtx }) {
  const { s, b } = ctx;
  const [status, setStatus] = useState("");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<ApdEvidence | "new" | null>(null);
  const extra = tableCustomFields(s, "evidence");
  const statuses = choices(s, "evidence_status");
  const verified = b.evidence.filter((e) => isDone(s, "evidence_status", e.status)).length;

  const rows = useMemo(
    () =>
      b.evidence
        .filter((e) => (!status || e.status === status) && (!cat || e.category === cat))
        .filter((e) => !q || [e.claim, e.source, e.notes, e.owner_name].join(" ").toLowerCase().includes(q.toLowerCase()))
        .sort((a, c) => Number(isDone(s, "evidence_status", a.status)) - Number(isDone(s, "evidence_status", c.status))),
    [b.evidence, status, cat, q, s]
  );

  async function changeStatus(e: ApdEvidence, next: string) {
    if (isDone(s, "evidence_status", next) && !e.source && !e.source_url) {
      const src = window.prompt(`To mark this ${next.toLowerCase()}, name the source (document, person or regulation):`);
      if (!src?.trim()) return toast.error("A source is needed to mark a fact as verified.");
      await updateRow("evidence", e.id, { source: src.trim(), ...evidencePatch(ctx, e, next) });
    } else {
      await updateRow("evidence", e.id, evidencePatch(ctx, e, next));
    }
    await log(ctx, `Evidence "${e.claim.slice(0, 80)}": ${e.status} → ${next}`);
    await ctx.reload();
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl bg-white p-4 shadow-md">
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Verified</p>
          <p className="mt-1 text-2xl font-bold">
            {verified} <span className="text-base font-semibold text-muted-foreground">/ {b.evidence.length}</span>
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${b.evidence.length ? (verified / b.evidence.length) * 100 : 0}%` }} />
          </div>
        </div>
        {statuses
          .filter((c) => !c.done)
          .slice(0, 3)
          .map((c) => (
            <button key={c.value} type="button" onClick={() => setStatus(status === c.value ? "" : c.value)} className={cn("rounded-3xl bg-white p-4 text-left shadow-md", status === c.value && "ring-2 ring-primary")}>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                <span className={cn("h-2 w-2 rounded-full", TONE_DOT[c.tone || "gray"])} /> {c.value}
              </p>
              <p className="mt-1 text-2xl font-bold">{b.evidence.filter((e) => e.status === c.value).length}</p>
              {c.description && <p className="text-xs text-muted-foreground">{c.description}</p>}
            </button>
          ))}
      </div>
      <Card
        title="Evidence log — verified vs unknown"
        subtitle="Every fact the APD relies on, with where it came from. Nothing counts as verified without a source."
        action={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-8 w-44 pl-8 text-sm" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className={inputClass + " h-8 w-auto text-xs"} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
              <option value="">All statuses</option>
              {statuses.map((c) => (
                <option key={c.value}>{c.value}</option>
              ))}
            </select>
            <select className={inputClass + " h-8 w-auto text-xs"} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category filter">
              <option value="">All categories</option>
              {choices(s, "evidence_category").map((c) => (
                <option key={c.value}>{c.value}</option>
              ))}
            </select>
            {ctx.canCreate && (
              <Button size="sm" onClick={() => setEdit("new")}>
                <Plus className="h-4 w-4" /> Add fact
              </Button>
            )}
          </>
        }
      >
        <p className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-violet-600" /> Use <button className="font-semibold text-primary underline" onClick={() => ctx.openTab("overview")}>Find missing information</button> on the Overview to have AI suggest facts to confirm.
        </p>
        {rows.length === 0 ? (
          <EmptyNote>No facts match.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3">Fact / question</th>
                  <th className="py-2 pr-3">Importance</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Confirm by</th>
                  {extra.map((f) => (
                    <th key={f.id} className="py-2 pr-3">
                      {f.label}
                    </th>
                  ))}
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => {
                  const done = isDone(s, "evidence_status", e.status);
                  return (
                    <tr key={e.id} className="border-t border-border align-top">
                      <td className="py-2 pr-3">
                        <button type="button" className="text-left" onClick={() => setEdit(e)}>
                          <span className="font-medium text-[#1e2c40]">{e.claim}</span>
                          {e.origin === "ai" && (
                            <ToneBadge tone="violet" className="ml-1.5 align-middle">
                              AI
                            </ToneBadge>
                          )}
                          <span className="block text-xs text-muted-foreground">{[e.category, done && e.verified_by ? `Verified by ${e.verified_by} ${fmtDate(e.verified_at, "MMM d")}` : null].filter(Boolean).join(" · ")}</span>
                        </button>
                      </td>
                      <td className="py-2 pr-3">
                        <ChoiceBadge s={s} list="priority" value={e.importance} />
                      </td>
                      <td className="max-w-[14rem] py-2 pr-3">
                        {e.source_url ? (
                          <a href={e.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">
                            {e.source || "Link"} <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className={cn(!e.source && "text-muted-foreground")}>{e.source || "—"}</span>
                        )}
                      </td>
                      <td className={cn("whitespace-nowrap py-2 pr-3", isOverdue(e.due_date, done) && "font-semibold text-red-600")}>
                        {e.owner_name || "—"}
                        {e.due_date && <span className="block text-xs">{fmtDate(e.due_date, "MMM d")}</span>}
                      </td>
                      {extra.map((f) => (
                        <td key={f.id} className="py-2 pr-3">
                          {formatCustom(f, e.custom?.[f.key])}
                        </td>
                      ))}
                      <td className="py-2">
                        {ctx.canEdit ? (
                          <div className="flex items-center gap-1">
                            <select className={inputClass + " h-8 w-32 text-xs"} value={e.status} onChange={(ev) => changeStatus(e, ev.target.value)} aria-label="Status">
                              {choices(s, "evidence_status", e.status).map((c) => (
                                <option key={c.value}>{c.value}</option>
                              ))}
                            </select>
                            {!done && (
                              <Button size="icon" variant="ghost" className="h-8 w-8" title="Mark verified" aria-label="Mark verified" onClick={() => changeStatus(e, verifiedStatus(s))}>
                                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                              </Button>
                            )}
                          </div>
                        ) : (
                          <ChoiceBadge s={s} list="evidence_status" value={e.status} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {edit && (
        <RecordDialog
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          title={edit === "new" ? "Add fact to confirm" : "Evidence"}
          description="Verified means you can name where it came from."
          fields={fieldsFor(s, "evidence")}
          initial={(edit === "new" ? { claim: "", status: unknownStatus(s), custom: {} } : edit) as unknown as Record<string, unknown>}
          settings={s}
          refs={ctx.refs}
          people={ctx.people}
          onSave={async (core, custom) => {
            const st = (core.status as string) || unknownStatus(s);
            if (isDone(s, "evidence_status", st) && !core.source && !core.source_url) throw new Error("Add the source before marking this verified.");
            if (edit === "new") {
              await insertRow("evidence", { ...core, custom, project_id: b.project.id, ...evidencePatch(ctx, { status: unknownStatus(s), verified_at: null, verified_by: null }, st) });
              await log(ctx, `Fact added to evidence log: ${String(core.claim).slice(0, 80)}`);
            } else {
              await updateRow("evidence", edit.id, { ...core, custom, ...evidencePatch(ctx, edit, st) });
            }
            await ctx.reload();
          }}
          onDelete={
            edit !== "new" && ctx.canDelete
              ? async () => {
                  await deleteRow("evidence", edit.id);
                  await ctx.reload();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
