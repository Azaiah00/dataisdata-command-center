"use client";

import { useState } from "react";
import { Eye, EyeOff, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SortableList } from "../SortableList";
import { SectionShell, TonePicker, uid } from "./shared";
import { supabase } from "@/lib/supabase";
import { LIST_LABELS } from "@/lib/apd/defaults";
import type { ApdSettings, Choice, ListKey } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

/** Which columns use each list — renames are carried over to existing records. */
const USED_IN: Record<ListKey, [string, string][]> = {
  project_status: [["apd_projects", "status"]],
  apd_type: [["apd_projects", "apd_type"], ["apd_templates", "apd_type"]],
  client_type: [["apd_projects", "client_type"]],
  phase_status: [["apd_phases", "status"]],
  deliverable_status: [["apd_deliverables", "status"]],
  item_status: [["apd_items", "status"]],
  priority: [["apd_items", "priority"], ["apd_evidence", "importance"]],
  level: [["apd_items", "likelihood"], ["apd_items", "impact"]],
  evidence_status: [["apd_evidence", "status"]],
  evidence_category: [["apd_evidence", "category"]],
  meeting_type: [["apd_meetings", "meeting_type"]],
  team_role: [["apd_team", "role"]],
  key_date_kind: [["apd_key_dates", "kind"]],
  key_date_status: [["apd_key_dates", "status"]],
  pricing_kind: [["apd_pricing_notes", "kind"]],
  pricing_status: [["apd_pricing_notes", "status"]],
};

type Row = Choice & { _id: string; _orig: string | null };

export function ListsPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [key, setKey] = useState<ListKey>("deliverable_status");
  const [lists, setLists] = useState<Record<string, Row[]>>(
    () => Object.fromEntries(Object.entries(s.lists).map(([k, list]) => [k, list.map((c) => ({ ...c, _id: uid(), _orig: c.value }))])) as Record<string, Row[]>
  );
  const [dirty, setDirty] = useState(false);
  const [carry, setCarry] = useState(true);

  const rows = lists[key] || [];
  const setRows = (next: Row[]) => {
    setLists((p) => ({ ...p, [key]: next }));
    setDirty(true);
  };
  const upd = (id: string, patch: Partial<Row>) => setRows(rows.map((r) => (r._id === id ? { ...r, ...patch } : r)));
  const value = Object.fromEntries(
    Object.entries(lists).map(([k, list]) => [k, list.filter((r) => r.value.trim()).map((r) => ({ value: r.value.trim(), tone: r.tone, description: r.description || undefined, hidden: r.hidden || undefined, done: r.done || undefined }))])
  ) as ApdSettings["lists"];

  async function carryRenames() {
    for (const [lk, list] of Object.entries(lists) as [ListKey, Row[]][]) {
      const values = list.map((r) => r.value.trim().toLowerCase());
      if (new Set(values).size !== values.length) throw new Error(`“${LIST_LABELS[lk].label}” has the same choice twice.`);
      if (!carry) continue;
      for (const r of list) {
        if (r._orig && r.value.trim() && r._orig !== r.value.trim()) {
          for (const [table, col] of USED_IN[lk]) {
            const { error } = await supabase.from(table).update({ [col]: r.value.trim() }).eq(col, r._orig);
            if (error) throw new Error(error.message);
          }
        }
      }
    }
  }

  return (
    <SectionShell
      section="lists"
      title="Dropdown lists"
      subtitle="Rename, recolor, reorder, hide or add choices. “Done” marks a finished state (it stops counting as open or overdue)."
      value={value}
      dirty={dirty}
      actor={actor}
      beforeSave={carryRenames}
      onSaved={() => setDirty(false)}
    >
      <div className="grid gap-4 lg:grid-cols-[15rem_1fr]">
        <div className="flex gap-1 overflow-x-auto lg:grid lg:content-start">
          {(Object.keys(LIST_LABELS) as ListKey[]).map((k) => (
            <button key={k} onClick={() => setKey(k)} className={cn("whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm font-medium", key === k ? "bg-[#1e2c40] text-white" : "hover:bg-muted")}>
              {LIST_LABELS[k].label}
            </button>
          ))}
        </div>
        <div className="grid content-start gap-3">
          <p className="text-sm text-muted-foreground">{LIST_LABELS[key].help}</p>
          <SortableList
            items={rows}
            getId={(r) => r._id}
            onReorder={setRows}
            render={(r, handle) => (
              <div className={cn("flex flex-wrap items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-border", r.hidden && "opacity-50")}>
                {handle}
                <Input className="h-8 w-48" value={r.value} onChange={(e) => upd(r._id, { value: e.target.value })} aria-label="Choice" />
                <TonePicker value={r.tone} onChange={(t) => upd(r._id, { tone: t })} />
                <label className="flex items-center gap-1.5 text-xs font-medium">
                  <Checkbox checked={!!r.done} onCheckedChange={(c) => upd(r._id, { done: c === true })} /> Done
                </label>
                <Input className="h-8 min-w-[10rem] w-auto flex-1 text-xs" placeholder="Description (optional)" value={r.description || ""} onChange={(e) => upd(r._id, { description: e.target.value })} />
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={r.hidden ? "Show" : "Hide"} title={r.hidden ? "Hidden from new choices" : "Hide from new choices"} onClick={() => upd(r._id, { hidden: !r.hidden })}>
                  {r.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  aria-label="Remove"
                  onClick={() => (rows.length > 1 ? setRows(rows.filter((x) => x._id !== r._id)) : undefined)}
                  title="Remove (records that use it keep the value)"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="outline" onClick={() => setRows([...rows, { value: "", tone: "gray", _id: uid(), _orig: null }])}>
              <Plus className="h-4 w-4" /> Add choice
            </Button>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox checked={carry} onCheckedChange={(c) => setCarry(c === true)} /> When I rename a choice, update existing records too
            </label>
          </div>
        </div>
      </div>
    </SectionShell>
  );
}
