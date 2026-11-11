"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { BadgeCheck, Columns3, List, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, ChoiceBadge, EmptyNote, TONE_DOT, inputClass } from "../ui";
import { SortableList } from "../SortableList";
import { RecordDialog } from "../RecordDialog";
import { DeliverableDialog, statusPatch } from "./DeliverableDialog";
import { log } from "./apply";
import type { WorkspaceCtx } from "./context";
import { deleteRow, fmtDate, insertRow, isOverdue, saveOrder, updateRow } from "@/lib/apd/data";
import { choices, isDone } from "@/lib/apd/settings";
import type { ApdDeliverable, ApdPhase, FieldSpec } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

const PHASE_FIELDS: FieldSpec[] = [
  { key: "name", label: "Phase name", type: "text", required: true, wide: true },
  { key: "status", label: "Status", type: "select", list: "phase_status" },
  { key: "start_date", label: "Start", type: "date" },
  { key: "end_date", label: "End", type: "date" },
  { key: "description", label: "Description", type: "textarea", wide: true },
];

export function PlanTab({ ctx }: { ctx: WorkspaceCtx }) {
  const { s, b } = ctx;
  const [view, setView] = useState<"list" | "board">("list");
  const [phases, setPhases] = useState<ApdPhase[] | null>(null);
  const [delivOrder, setDelivOrder] = useState<Record<string, ApdDeliverable[]>>({});
  const [edit, setEdit] = useState<{ d: ApdDeliverable | null; phaseId?: string | null } | null>(null);
  const [phaseEdit, setPhaseEdit] = useState<ApdPhase | "new" | null>(null);

  const phaseList = phases || b.phases;
  const groups = useMemo(() => {
    const g = phaseList.map((ph) => ({ ph, items: delivOrder[ph.id] || b.deliverables.filter((d) => d.phase_id === ph.id) }));
    const loose = b.deliverables.filter((d) => !d.phase_id || !phaseList.some((p) => p.id === d.phase_id));
    return { g, loose };
  }, [phaseList, b.deliverables, delivOrder]);

  async function setStatus(d: ApdDeliverable, status: string) {
    try {
      await updateRow("deliverable", d.id, statusPatch(ctx, d, status || null));
      await log(ctx, `${d.name}: ${d.status || "—"} → ${status || "—"}`);
      await ctx.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  async function reorderPhases(next: ApdPhase[]) {
    setPhases(next);
    await saveOrder("phase", next.map((p) => p.id));
    await ctx.reload();
    setPhases(null);
  }

  async function reorderDeliverables(phaseId: string, next: ApdDeliverable[]) {
    setDelivOrder((p) => ({ ...p, [phaseId]: next }));
    const base = (phaseList.findIndex((p) => p.id === phaseId) + 1) * 1000;
    await Promise.all(next.map((d, i) => updateRow("deliverable", d.id, { sort_order: base + (i + 1) * 10 })));
    await ctx.reload();
    setDelivOrder((p) => {
      const n = { ...p };
      delete n[phaseId];
      return n;
    });
  }

  const row = (d: ApdDeliverable, handle?: React.ReactNode) => {
    const done = isDone(s, "deliverable_status", d.status);
    const late = isOverdue(d.due_date, done);
    const checks = d.checklist?.length || 0;
    return (
      <div className="flex flex-col gap-2 rounded-2xl bg-white p-2.5 ring-1 ring-border sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {handle}
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEdit({ d })}>
            <span className={cn("block truncate text-sm font-semibold", done ? "text-muted-foreground line-through" : "text-[#1e2c40]")}>{d.name}</span>
            <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <span>{d.owner_name || "No owner"}</span>
              {d.approver_name && <span>Approver: {d.approver_name}</span>}
              {checks > 0 && (
                <span>
                  ✓ {d.checklist.filter((c) => c.done).length}/{checks}
                </span>
              )}
              {d.requires_approval && (
                <span className={cn("inline-flex items-center gap-0.5", d.approved_at ? "text-emerald-700" : "text-amber-700")}>
                  <BadgeCheck className="h-3 w-3" /> {d.approved_at ? "Approved" : "Needs approval"}
                </span>
              )}
            </span>
          </button>
        </div>
        <div className="flex items-center gap-2 pl-7 sm:pl-0">
          <span className={cn("w-24 text-xs", late ? "font-semibold text-red-600" : "text-muted-foreground")}>{d.due_date ? fmtDate(d.due_date, "MMM d") : "No due date"}</span>
          {ctx.canEdit ? (
            <select className={inputClass + " h-8 w-40 text-xs"} value={d.status || ""} onChange={(e) => setStatus(d, e.target.value)} aria-label={`Status of ${d.name}`}>
              <option value="">—</option>
              {choices(s, "deliverable_status", d.status).map((c) => (
                <option key={c.value}>{c.value}</option>
              ))}
            </select>
          ) : (
            <ChoiceBadge s={s} list="deliverable_status" value={d.status} />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-border">
          {(
            [
              ["list", "By phase", List],
              ["board", "Board", Columns3],
            ] as const
          ).map(([k, label, Icon]) => (
            <button key={k} onClick={() => setView(k)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold", view === k ? "bg-primary text-white" : "text-[#1e2c40]")}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
        {ctx.canCreate && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setPhaseEdit("new")}>
              <Plus className="h-4 w-4" /> Phase
            </Button>
            <Button onClick={() => setEdit({ d: null, phaseId: phaseList[0]?.id || null })}>
              <Plus className="h-4 w-4" /> Deliverable
            </Button>
          </div>
        )}
      </div>
      {view === "list" ? (
        <>
          {ctx.canEdit && phaseList.length > 1 && <p className="text-xs text-muted-foreground">Tip: drag ⋮⋮ to reorder phases and deliverables.</p>}
          {phaseList.length === 0 && groups.loose.length === 0 && <EmptyNote>No phases or deliverables yet.</EmptyNote>}
          <SortableList
            items={phaseList}
            getId={(p) => p.id}
            disabled={!ctx.canEdit}
            onReorder={reorderPhases}
            className="gap-4"
            render={(ph, handle) => {
              const items = groups.g.find((x) => x.ph.id === ph.id)?.items || [];
              const doneN = items.filter((d) => isDone(s, "deliverable_status", d.status)).length;
              return (
                <Card
                  title={
                    <span className="flex items-center gap-1">
                      {handle}
                      {ph.name}
                    </span>
                  }
                  subtitle={[`${doneN}/${items.length} done`, ph.start_date ? `${fmtDate(ph.start_date, "MMM d")} – ${fmtDate(ph.end_date, "MMM d")}` : null, ph.description].filter(Boolean).join(" · ")}
                  action={
                    <>
                      <ChoiceBadge s={s} list="phase_status" value={ph.status} />
                      {ctx.canEdit && (
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setPhaseEdit(ph)} aria-label={`Edit ${ph.name}`}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {ctx.canCreate && (
                        <Button size="sm" variant="ghost" onClick={() => setEdit({ d: null, phaseId: ph.id })}>
                          <Plus className="h-4 w-4" /> Add
                        </Button>
                      )}
                    </>
                  }
                >
                  {items.length === 0 ? (
                    <EmptyNote>No deliverables in this phase.</EmptyNote>
                  ) : (
                    <SortableList items={items} getId={(d) => d.id} disabled={!ctx.canEdit} onReorder={(next) => reorderDeliverables(ph.id, next)} render={(d, h) => row(d, h)} />
                  )}
                </Card>
              );
            }}
          />
          {groups.loose.length > 0 && (
            <Card title="Not in a phase">
              <div className="grid gap-2">
                {groups.loose.map((d) => (
                  <div key={d.id}>{row(d)}</div>
                ))}
              </div>
            </Card>
          )}
        </>
      ) : (
        <Board ctx={ctx} onOpen={(d) => setEdit({ d })} onMove={setStatus} />
      )}

      {edit && <DeliverableDialog key={edit.d?.id || "new"} ctx={ctx} deliverable={edit.d} phaseId={edit.phaseId} open onOpenChange={(o) => !o && setEdit(null)} />}
      {phaseEdit && (
        <RecordDialog
          open={!!phaseEdit}
          onOpenChange={(o) => !o && setPhaseEdit(null)}
          title={phaseEdit === "new" ? "Add phase" : "Edit phase"}
          fields={PHASE_FIELDS}
          initial={(phaseEdit === "new" ? { name: "", status: choices(s, "phase_status")[0]?.value } : phaseEdit) as unknown as Record<string, unknown>}
          settings={s}
          onSave={async (core) => {
            if (phaseEdit === "new") {
              await insertRow("phase", { ...core, project_id: b.project.id, sort_order: Math.max(0, ...b.phases.map((p) => p.sort_order)) + 10 });
              await log(ctx, `Phase added: ${core.name}`);
            } else {
              await updateRow("phase", phaseEdit.id, core);
              if (phaseEdit.name !== core.name && b.project.current_phase === phaseEdit.name) await updateRow("project", b.project.id, { current_phase: core.name });
            }
            await ctx.reload();
          }}
          onDelete={
            phaseEdit !== "new" && ctx.canDelete
              ? async () => {
                  await deleteRow("phase", phaseEdit.id);
                  await log(ctx, `Phase deleted: ${phaseEdit.name} (its deliverables moved to "Not in a phase")`);
                  await ctx.reload();
                }
              : undefined
          }
        >
          {phaseEdit !== "new" && ctx.canEdit && b.project.current_phase !== phaseEdit.name && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={async () => {
                await updateRow("project", b.project.id, { current_phase: phaseEdit.name });
                await log(ctx, `Current phase set to ${phaseEdit.name}`);
                await ctx.reload();
                setPhaseEdit(null);
              }}
            >
              Make this the current phase
            </Button>
          )}
        </RecordDialog>
      )}
    </div>
  );
}

/* ------------------------------ board (drag cards between status columns) ------------------------------ */

function Board({ ctx, onOpen, onMove }: { ctx: WorkspaceCtx; onOpen: (d: ApdDeliverable) => void; onMove: (d: ApdDeliverable, status: string) => Promise<void> }) {
  const { s, b } = ctx;
  const cols = choices(s, "deliverable_status");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }));
  const noStatus = b.deliverables.filter((d) => !d.status || !cols.some((c) => c.value === d.status));
  const onDragEnd = (e: DragEndEvent) => {
    const d = b.deliverables.find((x) => x.id === e.active.id);
    const raw = e.over?.id ? String(e.over.id) : null;
    const to = raw === "__none" ? "" : raw;
    if (!d || to === null || to === (d.status || "")) return;
    onMove(d, to);
  };
  const phaseName = (id: string | null) => b.phases.find((p) => p.id === id)?.name;
  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      {ctx.canEdit && <p className="text-xs text-muted-foreground">Drag a card to another column to change its status. Tap a card to open it.</p>}
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
        {noStatus.length > 0 && <Column id="__none" label="No status" tone="gray" items={noStatus} onOpen={onOpen} phaseName={phaseName} disabled={!ctx.canEdit} ctx={ctx} />}
        {cols.map((c) => (
          <Column key={c.value} id={c.value} label={c.value} tone={c.tone || "gray"} items={b.deliverables.filter((d) => d.status === c.value)} onOpen={onOpen} phaseName={phaseName} disabled={!ctx.canEdit} ctx={ctx} />
        ))}
      </div>
    </DndContext>
  );
}

function Column({
  id,
  label,
  tone,
  items,
  onOpen,
  phaseName,
  disabled,
  ctx,
}: {
  id: string;
  label: string;
  tone: keyof typeof TONE_DOT;
  items: ApdDeliverable[];
  onOpen: (d: ApdDeliverable) => void;
  phaseName: (id: string | null) => string | undefined;
  disabled: boolean;
  ctx: WorkspaceCtx;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div ref={setNodeRef} className={cn("flex w-64 shrink-0 flex-col gap-2 rounded-3xl bg-muted/60 p-3 transition-colors", isOver && "bg-secondary ring-2 ring-primary/40")}>
      <p className="flex items-center gap-2 px-1 text-sm font-bold text-[#1e2c40]">
        <span className={cn("h-2 w-2 rounded-full", TONE_DOT[tone])} /> {label} <span className="font-normal text-muted-foreground">{items.length}</span>
      </p>
      {items.map((d) => (
        <BoardCard key={d.id} d={d} onOpen={onOpen} phase={phaseName(d.phase_id)} disabled={disabled} ctx={ctx} />
      ))}
      {items.length === 0 && <p className="px-1 py-4 text-center text-xs text-muted-foreground">Drop here</p>}
    </div>
  );
}

function BoardCard({ d, onOpen, phase, disabled, ctx }: { d: ApdDeliverable; onOpen: (d: ApdDeliverable) => void; phase?: string; disabled: boolean; ctx: WorkspaceCtx }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: d.id, disabled });
  const late = isOverdue(d.due_date, isDone(ctx.s, "deliverable_status", d.status));
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(d)}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn("cursor-pointer touch-none rounded-2xl bg-white p-3 text-left shadow-sm ring-1 ring-border", isDragging && "z-20 shadow-lg ring-primary")}
    >
      <p className="text-sm font-semibold text-[#1e2c40]">{d.name}</p>
      {phase && <p className="mt-0.5 truncate text-xs text-muted-foreground">{phase}</p>}
      <p className="mt-1.5 flex justify-between text-xs">
        <span className="truncate text-muted-foreground">{d.owner_name || "No owner"}</span>
        <span className={late ? "font-semibold text-red-600" : "text-muted-foreground"}>{d.due_date ? fmtDate(d.due_date, "MMM d") : ""}</span>
      </p>
    </div>
  );
}
