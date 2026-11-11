"use client";

import { useState } from "react";
import { Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, ChoiceBadge, EmptyNote } from "../ui";
import { RecordDialog, formatCustom } from "../RecordDialog";
import { fieldsFor, tableCustomFields, type WorkspaceCtx } from "./context";
import { log } from "./apply";
import { deleteRow, fmtDate, insertRow, money, updateRow } from "@/lib/apd/data";
import { choices } from "@/lib/apd/settings";
import type { ApdPricingNote } from "@/lib/apd/types";

/** Totals are plain sums done in code — AI never sees or produces these numbers. */
export function PricingTab({ ctx }: { ctx: WorkspaceCtx }) {
  const { s, b } = ctx;
  const [edit, setEdit] = useState<ApdPricingNote | "new" | null>(null);
  const extra = tableCustomFields(s, "pricing");
  const byStatus = choices(s, "pricing_status").map((c) => ({ c, total: b.pricing.filter((n) => n.status === c.value).reduce((t, n) => t + (Number(n.amount) || 0), 0), n: b.pricing.filter((n) => n.status === c.value).length }));

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {byStatus.map(({ c, total, n }) => (
          <div key={c.value} className="rounded-3xl bg-white p-4 shadow-md">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{c.value}</p>
            <p className="mt-1 text-xl font-bold">{money(total)}</p>
            <p className="text-xs text-muted-foreground">{n} item{n === 1 ? "" : "s"}</p>
          </div>
        ))}
      </div>
      <Card
        title={
          <span className="flex items-center gap-1.5">
            <Lock className="h-4 w-4 text-muted-foreground" /> Pricing & payment notes
          </span>
        }
        subtitle="Sensitive — only people with the APD Pricing & Payments section can see this tab. Not sent to AI."
        action={
          ctx.canPricing.create && (
            <Button size="sm" onClick={() => setEdit("new")}>
              <Plus className="h-4 w-4" /> Add note
            </Button>
          )
        }
      >
        {b.pricing.length === 0 ? (
          <EmptyNote>No pricing or payment notes yet.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Date</th>
                  {extra.map((f) => (
                    <th key={f.id} className="py-2 pr-3">
                      {f.label}
                    </th>
                  ))}
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {b.pricing.map((n) => (
                  <tr key={n.id} className="border-t border-border align-top">
                    <td className="py-2 pr-3">
                      <button type="button" className="text-left" onClick={() => (ctx.canPricing.edit ? setEdit(n) : undefined)}>
                        <span className="font-medium text-[#1e2c40]">{n.title}</span>
                        {n.notes && <span className="block max-w-md truncate text-xs text-muted-foreground">{n.notes}</span>}
                      </button>
                    </td>
                    <td className="py-2 pr-3">
                      <ChoiceBadge s={s} list="pricing_kind" value={n.kind} />
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3">{fmtDate(n.due_date, "MMM d, yyyy")}</td>
                    {extra.map((f) => (
                      <td key={f.id} className="py-2 pr-3">
                        {formatCustom(f, n.custom?.[f.key])}
                      </td>
                    ))}
                    <td className="py-2 pr-3 text-right font-semibold">{n.amount !== null ? money(n.amount) : "—"}</td>
                    <td className="py-2">
                      <ChoiceBadge s={s} list="pricing_status" value={n.status} />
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
          title={edit === "new" ? "Add pricing / payment note" : edit.title}
          fields={fieldsFor(s, "pricing")}
          initial={(edit === "new" ? { title: "", custom: {} } : edit) as unknown as Record<string, unknown>}
          settings={s}
          onSave={async (core, custom) => {
            if (edit === "new") {
              await insertRow("pricing", { ...core, custom, project_id: b.project.id, created_by: ctx.actor });
              await log(ctx, `Pricing note added: ${core.title}`);
            } else {
              await updateRow("pricing", edit.id, { ...core, custom });
            }
            await ctx.reload();
          }}
          onDelete={
            edit !== "new" && ctx.canPricing.delete
              ? async () => {
                  await deleteRow("pricing", edit.id);
                  await ctx.reload();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
