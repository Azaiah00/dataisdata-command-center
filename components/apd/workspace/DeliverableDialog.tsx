"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, ClipboardCheck, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { RecordDialog } from "../RecordDialog";
import { fieldsFor, type WorkspaceCtx } from "./context";
import { log } from "./apply";
import { CheckDialog } from "./CheckDialog";
import { deleteRow, insertRow, updateRow } from "@/lib/apd/data";
import { isDone } from "@/lib/apd/settings";
import type { ApdDeliverable, ChecklistItem } from "@/lib/apd/types";

/** Patch for a status change: stamp completed_at when a finished status is chosen. */
export function statusPatch(ctx: WorkspaceCtx, d: Pick<ApdDeliverable, "status" | "completed_at">, status: string | null) {
  const done = isDone(ctx.s, "deliverable_status", status);
  const wasDone = isDone(ctx.s, "deliverable_status", d.status);
  return { status, completed_at: done ? (wasDone ? d.completed_at : new Date().toISOString()) : null };
}

export function DeliverableDialog({
  ctx,
  deliverable,
  phaseId,
  open,
  onOpenChange,
}: {
  ctx: WorkspaceCtx;
  deliverable: ApdDeliverable | null;
  phaseId?: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { s, b } = ctx;
  const [checklist, setChecklist] = useState<ChecklistItem[]>(() => (deliverable?.checklist ? [...deliverable.checklist] : []));
  const [newItem, setNewItem] = useState("");
  const [checkOpen, setCheckOpen] = useState(false);

  const initial = deliverable || { name: "", phase_id: phaseId || null, status: s.lists.deliverable_status.find((c) => !c.hidden)?.value || null, custom: {} };
  const approvedChoice = s.lists.deliverable_status.find((c) => c.done && !c.hidden)?.value || null;

  async function approve() {
    if (!deliverable) return;
    await updateRow("deliverable", deliverable.id, { approved_by: ctx.actor, approved_at: new Date().toISOString(), ...statusPatch(ctx, deliverable, approvedChoice) });
    await log(ctx, `Deliverable approved: ${deliverable.name}`);
    await ctx.reload();
    toast.success("Marked approved.");
    onOpenChange(false);
  }

  return (
    <>
      <RecordDialog
        open={open}
        onOpenChange={onOpenChange}
        title={deliverable ? deliverable.name : "Add deliverable"}
        description={deliverable?.approved_at ? `Approved by ${deliverable.approved_by || "—"}` : undefined}
        fields={fieldsFor(s, "deliverable")}
        initial={initial as unknown as Record<string, unknown>}
        settings={s}
        refs={ctx.refs}
        people={ctx.people}
        onSave={async (core, custom) => {
          const row = { ...core, custom, checklist };
          if (deliverable) {
            await updateRow("deliverable", deliverable.id, { ...row, ...statusPatch(ctx, deliverable, (core.status as string) || null) });
            if (core.status !== deliverable.status) await log(ctx, `${deliverable.name}: ${deliverable.status || "—"} → ${core.status || "—"}`);
          } else {
            await insertRow("deliverable", { ...row, project_id: b.project.id, sort_order: Math.max(0, ...b.deliverables.map((d) => d.sort_order)) + 10, ...statusPatch(ctx, { status: null, completed_at: null }, (core.status as string) || null) });
            await log(ctx, `Deliverable added: ${core.name}`);
          }
          await ctx.reload();
        }}
        onDelete={
          deliverable && ctx.canDelete
            ? async () => {
                await deleteRow("deliverable", deliverable.id);
                await log(ctx, `Deliverable deleted: ${deliverable.name}`);
                await ctx.reload();
              }
            : undefined
        }
      >
        <div className="grid gap-2 rounded-2xl bg-muted/50 p-3">
          <p className="text-sm font-semibold">
            Checklist <span className="font-normal text-muted-foreground">({checklist.filter((c) => c.done).length}/{checklist.length} done)</span>
          </p>
          {checklist.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <Checkbox checked={c.done} onCheckedChange={(v) => setChecklist((p) => p.map((x, j) => (j === i ? { ...x, done: v === true } : x)))} aria-label={c.text} />
              <Input className="h-8 bg-white" value={c.text} onChange={(e) => setChecklist((p) => p.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
              <button type="button" aria-label="Remove" className="text-muted-foreground hover:text-destructive" onClick={() => setChecklist((p) => p.filter((_, j) => j !== i))}>
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input
              className="h-8 bg-white"
              placeholder="Add a checklist item"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newItem.trim()) {
                  e.preventDefault();
                  setChecklist((p) => [...p, { text: newItem.trim(), done: false }]);
                  setNewItem("");
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (!newItem.trim()) return;
                setChecklist((p) => [...p, { text: newItem.trim(), done: false }]);
                setNewItem("");
              }}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {deliverable && (
          <div className="flex flex-wrap gap-2">
            {(ctx.s.ai.enabled || ctx.s.rules.length > 0) && (
              <Button type="button" variant="outline" size="sm" onClick={() => setCheckOpen(true)}>
                <ClipboardCheck className="h-4 w-4" /> Check against APD process
              </Button>
            )}
            {deliverable.requires_approval && !deliverable.approved_at && ctx.canEdit && (
              <Button type="button" variant="outline" size="sm" onClick={approve}>
                <BadgeCheck className="h-4 w-4 text-emerald-600" /> Record approval
              </Button>
            )}
          </div>
        )}
      </RecordDialog>
      {deliverable && checkOpen && <CheckDialog ctx={ctx} deliverable={deliverable} open={checkOpen} onOpenChange={setCheckOpen} />}
    </>
  );
}
