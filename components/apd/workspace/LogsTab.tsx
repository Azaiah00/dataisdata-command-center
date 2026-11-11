"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, ChoiceBadge, EmptyNote, ToneBadge, inputClass } from "../ui";
import { RecordDialog, customToSpec, formatCustom } from "../RecordDialog";
import { tableCustomFields, type WorkspaceCtx } from "./context";
import { log } from "./apply";
import { CORE_FIELDS, ITEM_FIELD_SPECS } from "@/lib/apd/defaults";
import { deleteRow, fmtDate, insertRow, isOverdue, updateRow } from "@/lib/apd/data";
import { choices, customFieldsFor, firstChoice, isDone, kindOf, visibleKinds } from "@/lib/apd/settings";
import type { ApdItem, FieldSpec } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

export function itemFields(ctx: WorkspaceCtx, kind: string): FieldSpec[] {
  const k = kindOf(ctx.s, kind);
  return [...CORE_FIELDS.item, ...k.fields.map((f) => ITEM_FIELD_SPECS[f]), ...customFieldsFor(ctx.s, "item", kind).map(customToSpec)];
}

export function closePatch(ctx: WorkspaceCtx, it: Pick<ApdItem, "status" | "closed_at">, status: string | null) {
  const done = isDone(ctx.s, "item_status", status);
  return { status, closed_at: done ? (isDone(ctx.s, "item_status", it.status) ? it.closed_at : new Date().toISOString()) : null };
}

export function LogsTab({ ctx }: { ctx: WorkspaceCtx }) {
  const { s, b } = ctx;
  const kinds = visibleKinds(s);
  const [kind, setKind] = useState<string>(kinds[0]?.key || "action");
  const [show, setShow] = useState<"open" | "all">("open");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<ApdItem | "new" | null>(null);
  const k = kindOf(s, kind);
  const extra = tableCustomFields(s, "item", kind);
  const iDone = (st: string | null) => isDone(s, "item_status", st);

  const rows = useMemo(
    () =>
      b.items
        .filter((i) => i.kind === kind && (show === "all" || !iDone(i.status)))
        .filter((i) => !q || [i.title, i.details, i.owner_name, i.resolution].join(" ").toLowerCase().includes(q.toLowerCase()))
        .sort((a, c) => Number(iDone(a.status)) - Number(iDone(c.status)) || (a.due_date || "9999").localeCompare(c.due_date || "9999")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b.items, kind, show, q, s]
  );

  async function setStatus(it: ApdItem, status: string) {
    try {
      await updateRow("item", it.id, closePatch(ctx, it, status || null));
      await log(ctx, `${kindOf(s, it.kind).singular} "${it.title}": ${it.status || "—"} → ${status || "—"}`);
      await ctx.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  const has = (f: string) => k.fields.includes(f as never);
  const deliverableName = (id: string | null) => b.deliverables.find((d) => d.id === id)?.name;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-1.5">
        {kinds.map((x) => {
          const n = b.items.filter((i) => i.kind === x.key && !iDone(i.status)).length;
          return (
            <button
              key={x.key}
              onClick={() => setKind(x.key)}
              className={cn("rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition", kind === x.key ? "bg-[#1e2c40] text-white ring-[#1e2c40]" : "bg-white text-[#1e2c40] ring-border hover:bg-muted")}
              title={x.description}
            >
              {x.label}
              <span className={cn("ml-1.5 rounded-full px-1.5 text-xs", kind === x.key ? "bg-white/20" : "bg-muted")}>{n}</span>
            </button>
          );
        })}
      </div>
      <Card
        title={k.label}
        subtitle={k.description}
        action={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-8 w-44 pl-8 text-sm" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className={inputClass + " h-8 w-auto text-xs"} value={show} onChange={(e) => setShow(e.target.value as "open" | "all")} aria-label="Show">
              <option value="open">Open only</option>
              <option value="all">All</option>
            </select>
            {ctx.canCreate && (
              <Button size="sm" onClick={() => setEdit("new")}>
                <Plus className="h-4 w-4" /> Add {k.singular.toLowerCase()}
              </Button>
            )}
          </>
        }
      >
        {rows.length === 0 ? (
          <EmptyNote>{show === "open" ? `No open ${k.label.toLowerCase()}.` : `No ${k.label.toLowerCase()} yet.`}</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3">{k.singular}</th>
                  {has("owner_name") && <th className="py-2 pr-3">Owner</th>}
                  {has("decided_by") && <th className="py-2 pr-3">Decided by</th>}
                  {(has("due_date") || has("decision_date")) && <th className="py-2 pr-3">{has("due_date") ? "Due" : "Date"}</th>}
                  {has("priority") && <th className="py-2 pr-3">Priority</th>}
                  {has("likelihood") && <th className="py-2 pr-3">Likelihood / impact</th>}
                  {extra.map((f) => (
                    <th key={f.id} className="py-2 pr-3">
                      {f.label}
                    </th>
                  ))}
                  {has("status") && <th className="py-2">Status</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((it) => {
                  const done = iDone(it.status);
                  const late = isOverdue(it.due_date, done);
                  return (
                    <tr key={it.id} className="border-t border-border align-top">
                      <td className="py-2 pr-3">
                        <button type="button" className="text-left" onClick={() => setEdit(it)}>
                          <span className={cn("font-medium", done ? "text-muted-foreground line-through" : "text-[#1e2c40]")}>{it.title}</span>
                          {it.source === "ai" && (
                            <ToneBadge tone="violet" className="ml-1.5 align-middle">
                              <Sparkles className="h-3 w-3" /> AI
                            </ToneBadge>
                          )}
                          {(it.details || it.resolution) && <span className="block max-w-md truncate text-xs text-muted-foreground">{it.resolution || it.details}</span>}
                          {it.deliverable_id && <span className="block text-xs text-primary">↳ {deliverableName(it.deliverable_id)}</span>}
                        </button>
                      </td>
                      {has("owner_name") && <td className="py-2 pr-3">{it.owner_name || "—"}</td>}
                      {has("decided_by") && <td className="py-2 pr-3">{it.decided_by || "—"}</td>}
                      {(has("due_date") || has("decision_date")) && (
                        <td className={cn("whitespace-nowrap py-2 pr-3", late && "font-semibold text-red-600")}>{fmtDate(has("due_date") ? it.due_date : it.decision_date, "MMM d")}</td>
                      )}
                      {has("priority") && (
                        <td className="py-2 pr-3">
                          <ChoiceBadge s={s} list="priority" value={it.priority} />
                        </td>
                      )}
                      {has("likelihood") && (
                        <td className="py-2 pr-3">
                          <span className="flex gap-1">
                            <ChoiceBadge s={s} list="level" value={it.likelihood} />
                            <ChoiceBadge s={s} list="level" value={it.impact} />
                          </span>
                        </td>
                      )}
                      {extra.map((f) => (
                        <td key={f.id} className="py-2 pr-3">
                          {formatCustom(f, it.custom?.[f.key])}
                        </td>
                      ))}
                      {has("status") && (
                        <td className="py-2">
                          {ctx.canEdit ? (
                            <select className={inputClass + " h-8 w-36 text-xs"} value={it.status || ""} onChange={(e) => setStatus(it, e.target.value)} aria-label="Status">
                              <option value="">—</option>
                              {choices(s, "item_status", it.status).map((c) => (
                                <option key={c.value}>{c.value}</option>
                              ))}
                            </select>
                          ) : (
                            <ChoiceBadge s={s} list="item_status" value={it.status} />
                          )}
                        </td>
                      )}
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
          title={edit === "new" ? `Add ${k.singular.toLowerCase()}` : `${kindOf(s, edit.kind).singular}`}
          description={edit !== "new" ? `Added ${fmtDate(edit.created_at)}${edit.created_by ? ` by ${edit.created_by}` : ""}${edit.source === "ai" ? " · from an AI draft" : edit.source === "meeting" ? " · from a meeting" : ""}` : undefined}
          fields={itemFields(ctx, edit === "new" ? kind : edit.kind)}
          initial={(edit === "new" ? { title: "", status: firstChoice(s, "item_status"), custom: {} } : edit) as unknown as Record<string, unknown>}
          settings={s}
          refs={ctx.refs}
          people={ctx.people}
          onSave={async (core, custom) => {
            if (edit === "new") {
              await insertRow("item", { ...core, custom, kind, project_id: b.project.id, created_by: ctx.actor, ...closePatch(ctx, { status: null, closed_at: null }, (core.status as string) || null) });
              await log(ctx, `${k.singular} added: ${core.title}`);
            } else {
              await updateRow("item", edit.id, { ...core, custom, ...closePatch(ctx, edit, (core.status as string) ?? edit.status) });
            }
            await ctx.reload();
          }}
          onDelete={
            edit !== "new" && ctx.canDelete
              ? async () => {
                  await deleteRow("item", edit.id);
                  await log(ctx, `${kindOf(s, edit.kind).singular} deleted: ${edit.title}`);
                  await ctx.reload();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
