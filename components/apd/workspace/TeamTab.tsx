"use client";

import { useState } from "react";
import { Mail, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, ChoiceBadge, EmptyNote } from "../ui";
import { RecordDialog, formatCustom } from "../RecordDialog";
import { fieldsFor, tableCustomFields, type WorkspaceCtx } from "./context";
import { log } from "./apply";
import { deleteRow, insertRow, isOverdue, updateRow } from "@/lib/apd/data";
import { isDone } from "@/lib/apd/settings";
import type { ApdTeamMember } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

export function workloadRows(ctx: WorkspaceCtx) {
  const { s, b } = ctx;
  const names = Array.from(
    new Set([
      ...b.team.map((t) => t.person_name),
      ...b.deliverables.flatMap((d) => [d.owner_name, d.reviewer_name, d.approver_name]),
      ...b.items.map((i) => i.owner_name),
    ].filter((x): x is string => !!x))
  );
  const openD = b.deliverables.filter((d) => !isDone(s, "deliverable_status", d.status));
  const openI = b.items.filter((i) => !isDone(s, "item_status", i.status));
  return names
    .map((n) => {
      const owner = openD.filter((d) => d.owner_name === n);
      const items = openI.filter((i) => i.owner_name === n);
      return {
        name: n,
        member: b.team.find((t) => t.person_name === n) || null,
        owner: owner.length,
        reviewer: openD.filter((d) => d.reviewer_name === n).length,
        approver: openD.filter((d) => d.approver_name === n).length,
        items: items.length,
        overdue: owner.filter((d) => isOverdue(d.due_date, false)).length + items.filter((i) => isOverdue(i.due_date, false)).length,
      };
    })
    .sort((a, c) => c.owner + c.items - (a.owner + a.items));
}

export function TeamTab({ ctx }: { ctx: WorkspaceCtx }) {
  const { s, b } = ctx;
  const [edit, setEdit] = useState<ApdTeamMember | "new" | null>(null);
  const rows = workloadRows(ctx);
  const extra = tableCustomFields(s, "team");
  const max = Math.max(1, ...rows.map((r) => r.owner + r.items));

  return (
    <div className="grid gap-6">
      <Card
        title="Team & responsibilities"
        subtitle="Names here are suggested in every Owner / Reviewer / Approver box."
        action={
          ctx.canCreate && (
            <Button size="sm" onClick={() => setEdit("new")}>
              <Plus className="h-4 w-4" /> Add person
            </Button>
          )
        }
      >
        {b.team.length === 0 ? (
          <EmptyNote>No one added yet. Add DataIsData staff and state contacts with their roles.</EmptyNote>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {b.team.map((t) => (
              <button key={t.id} type="button" disabled={!ctx.canEdit} onClick={() => setEdit(t)} className="grid content-start gap-1.5 rounded-2xl p-4 text-left ring-1 ring-border hover:bg-muted/40">
                <span className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-[#1e2c40]">{t.person_name}</span>
                  {t.role && <ChoiceBadge s={s} list="team_role" value={t.role} />}
                </span>
                <span className="text-xs text-muted-foreground">
                  {[t.organization, t.capacity_hours ? `${t.capacity_hours} h/week` : null].filter(Boolean).join(" · ") || "—"}
                </span>
                {t.email && (
                  <span className="flex items-center gap-1 text-xs text-primary">
                    <Mail className="h-3 w-3" /> {t.email}
                  </span>
                )}
                {t.responsibility && <span className="whitespace-pre-wrap text-sm text-[#1e2c40]">{t.responsibility}</span>}
                {extra.map((f) => (
                  <span key={f.id} className="text-xs text-muted-foreground">
                    {f.label}: {formatCustom(f, t.custom?.[f.key])}
                  </span>
                ))}
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card title="Who owns what" subtitle="Open work only. Owner = responsible, Reviewer and Approver come from each deliverable.">
        {rows.length === 0 ? (
          <EmptyNote>Assign owners to deliverables and log items to see workload.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3">Person</th>
                  <th className="py-2 pr-3 text-right">Owns</th>
                  <th className="py-2 pr-3 text-right">Reviews</th>
                  <th className="py-2 pr-3 text-right">Approves</th>
                  <th className="py-2 pr-3 text-right">Log items</th>
                  <th className="py-2 pr-3 text-right">Overdue</th>
                  <th className="w-1/4 py-2">Load</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name} className="border-t border-border">
                    <td className="py-2 pr-3 font-medium">
                      {r.name}
                      {!r.member && <span className="ml-1 text-xs text-muted-foreground">(not on team list)</span>}
                    </td>
                    <td className="py-2 pr-3 text-right">{r.owner}</td>
                    <td className="py-2 pr-3 text-right">{r.reviewer}</td>
                    <td className="py-2 pr-3 text-right">{r.approver}</td>
                    <td className="py-2 pr-3 text-right">{r.items}</td>
                    <td className={cn("py-2 pr-3 text-right", r.overdue && "font-semibold text-red-600")}>{r.overdue}</td>
                    <td className="py-2">
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${((r.owner + r.items) / max) * 100}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {edit && (
        <RecordDialog
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          title={edit === "new" ? "Add person" : edit.person_name}
          fields={fieldsFor(s, "team")}
          initial={(edit === "new" ? { person_name: "", custom: {} } : edit) as unknown as Record<string, unknown>}
          settings={s}
          onSave={async (core, custom) => {
            if (edit === "new") {
              await insertRow("team", { ...core, custom, project_id: b.project.id, sort_order: (b.team.length + 1) * 10 });
              await log(ctx, `${core.person_name} added to the team`);
            } else {
              await updateRow("team", edit.id, { ...core, custom });
            }
            await ctx.reload();
          }}
          onDelete={
            edit !== "new" && ctx.canDelete
              ? async () => {
                  await deleteRow("team", edit.id);
                  await log(ctx, `${edit.person_name} removed from the team`);
                  await ctx.reload();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
