"use client";

import { useState } from "react";
import { Eye, EyeOff, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SortableList } from "../SortableList";
import { SectionShell, TonePicker } from "./shared";
import { ITEM_FIELD_LABELS } from "@/lib/apd/defaults";
import { slugKey } from "@/lib/apd/settings";
import type { ApdSettings, ItemFieldKey, KindDef } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

export function KindsPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [kinds, setKinds] = useState<KindDef[]>(s.kinds);
  const [dirty, setDirty] = useState(false);
  const set = (next: KindDef[]) => {
    setKinds(next);
    setDirty(true);
  };
  const upd = (key: string, patch: Partial<KindDef>) => set(kinds.map((k) => (k.key === key ? { ...k, ...patch } : k)));

  return (
    <SectionShell
      section="kinds"
      title="Log types"
      subtitle="Blockers, decisions, risks, actions, approvals and more. Rename them, choose which fields each one asks for, hide what you don't use, or add your own (e.g. “CMS questions”)."
      value={kinds}
      dirty={dirty}
      actor={actor}
      onSaved={() => setDirty(false)}
    >
      <SortableList
        items={kinds}
        getId={(k) => k.key}
        onReorder={set}
        render={(k, handle) => (
          <div className={cn("grid gap-2 rounded-xl bg-white p-3 ring-1 ring-border", k.hidden && "opacity-50")}>
            <div className="flex flex-wrap items-center gap-2">
              {handle}
              <Input className="h-8 w-44" value={k.label} onChange={(e) => upd(k.key, { label: e.target.value })} aria-label="Plural name" title="Name (plural)" />
              <Input className="h-8 w-36" value={k.singular} onChange={(e) => upd(k.key, { singular: e.target.value })} aria-label="Singular name" title="Name (one)" />
              <TonePicker value={k.tone} onChange={(t) => upd(k.key, { tone: t })} />
              <span className="flex-1" />
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={k.hidden ? "Show" : "Hide"} onClick={() => upd(k.key, { hidden: !k.hidden })}>
                {k.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              {!k.builtIn && (
                <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label="Delete" onClick={() => window.confirm(`Delete the “${k.label}” log type? Entries already saved stay in the database but won't be shown.`) && set(kinds.filter((x) => x.key !== k.key))}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <Input className="h-8 text-xs" placeholder="Short description" value={k.description || ""} onChange={(e) => upd(k.key, { description: e.target.value })} />
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pl-1 text-xs">
              {(Object.keys(ITEM_FIELD_LABELS) as ItemFieldKey[]).map((f) => (
                <label key={f} className="flex items-center gap-1.5">
                  <Checkbox checked={k.fields.includes(f)} onCheckedChange={(c) => upd(k.key, { fields: c === true ? [...k.fields, f] : k.fields.filter((x) => x !== f) })} />
                  {ITEM_FIELD_LABELS[f]}
                </label>
              ))}
            </div>
          </div>
        )}
      />
      <Button
        size="sm"
        variant="outline"
        className="mt-3"
        onClick={() => set([...kinds, { key: slugKey("custom log", kinds.map((k) => k.key)), label: "New log", singular: "Entry", tone: "gray", fields: ["owner_name", "due_date", "status"] }])}
      >
        <Plus className="h-4 w-4" /> Add log type
      </Button>
    </SectionShell>
  );
}
