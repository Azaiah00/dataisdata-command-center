"use client";

import { useState } from "react";
import { ChevronDown, Eye, EyeOff, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SortableList } from "../SortableList";
import { inputClass } from "../ui";
import { SectionShell, uid } from "./shared";
import { CORE_FIELDS, ENTITY_LABELS } from "@/lib/apd/defaults";
import { slugKey, visibleKinds } from "@/lib/apd/settings";
import type { ApdSettings, CustomFieldDef, Entity } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

const TYPES: { value: CustomFieldDef["type"]; label: string }[] = [
  { value: "text", label: "Short text" },
  { value: "textarea", label: "Long text" },
  { value: "number", label: "Number" },
  { value: "currency", label: "Money ($)" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Yes / no" },
  { value: "url", label: "Link" },
  { value: "person", label: "Person" },
];

export function FieldsPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [entity, setEntity] = useState<Entity>("deliverable");
  const [fields, setFields] = useState<CustomFieldDef[]>(s.fields);
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState<string | null>(null);


  const mine = fields.filter((f) => f.entity === entity);
  const set = (next: CustomFieldDef[]) => {
    setFields(next);
    setDirty(true);
  };
  const upd = (id: string, patch: Partial<CustomFieldDef>) => set(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const reorder = (next: CustomFieldDef[]) => set([...fields.filter((f) => f.entity !== entity), ...next]);

  function add() {
    const label = "New field";
    const taken = [...CORE_FIELDS[entity].map((f) => f.key), ...fields.filter((f) => f.entity === entity).map((f) => f.key)];
    const f: CustomFieldDef = { id: uid(), entity, key: slugKey(label, taken), label, type: "text", showInTable: false };
    set([...fields, f]);
    setOpen(f.id);
  }

  return (
    <SectionShell
      section="fields"
      title="Custom fields"
      subtitle="Add your own fields to any form. They show up in the add/edit form right away — no developer needed."
      value={fields.map((f) => ({ ...f, label: f.label.trim() || "Untitled", options: f.type === "select" ? (f.options || []).map((o) => o.trim()).filter(Boolean) : undefined }))}
      dirty={dirty}
      actor={actor}
      onSaved={() => setDirty(false)}
    >
      <div className="grid gap-4 lg:grid-cols-[15rem_1fr]">
        <div className="flex gap-1 overflow-x-auto lg:grid lg:content-start">
          {(Object.keys(ENTITY_LABELS) as Entity[]).map((k) => (
            <button key={k} onClick={() => setEntity(k)} className={cn("whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm font-medium", entity === k ? "bg-[#1e2c40] text-white" : "hover:bg-muted")}>
              {ENTITY_LABELS[k]}
              <span className="ml-1 text-xs opacity-70">{fields.filter((f) => f.entity === k).length || ""}</span>
            </button>
          ))}
        </div>
        <div className="grid content-start gap-3">
          <p className="text-sm text-muted-foreground">
            Built-in: {CORE_FIELDS[entity].map((f) => f.label).join(", ")}
            {entity === "item" ? " + the fields chosen per log type" : ""}.
          </p>
          {mine.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No custom fields here yet.</p>}
          <SortableList
            items={mine}
            getId={(f) => f.id}
            onReorder={reorder}
            render={(f, handle) => (
              <div className={cn("rounded-xl bg-white p-2 ring-1 ring-border", f.hidden && "opacity-50")}>
                <div className="flex flex-wrap items-center gap-2">
                  {handle}
                  <Input className="h-8 min-w-[10rem] w-auto flex-1" value={f.label} onChange={(e) => upd(f.id, { label: e.target.value })} aria-label="Field label" />
                  <select className={inputClass + " h-8 w-36 text-xs"} value={f.type} onChange={(e) => upd(f.id, { type: e.target.value as CustomFieldDef["type"] })} aria-label="Field type">
                    {TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1.5 text-xs font-medium">
                    <Checkbox checked={!!f.showInTable} onCheckedChange={(c) => upd(f.id, { showInTable: c === true })} /> Show in lists
                  </label>
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setOpen(open === f.id ? null : f.id)} aria-label="More options">
                    <ChevronDown className={cn("h-4 w-4 transition-transform", open === f.id && "rotate-180")} />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={f.hidden ? "Show" : "Hide"} onClick={() => upd(f.id, { hidden: !f.hidden })}>
                    {f.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    aria-label="Delete field"
                    onClick={() => window.confirm(`Delete the field “${f.label}”? Values already entered stay saved but won't be shown. (Hide it instead to keep it handy.)`) && set(fields.filter((x) => x.id !== f.id))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                {(open === f.id || (f.type === "select" && !(f.options || []).length)) && (
                  <div className="mt-2 grid gap-2 pl-8 sm:grid-cols-2">
                    {f.type === "select" && (
                      <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                        Choices (comma separated)
                        <Input className="h-8" value={(f.options || []).join(", ")} onChange={(e) => upd(f.id, { options: e.target.value.split(",").map((x) => x.trimStart()) })} />
                      </label>
                    )}
                    <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                      Help text (optional)
                      <Input className="h-8" value={f.help || ""} onChange={(e) => upd(f.id, { help: e.target.value })} />
                    </label>
                    {entity === "item" && (
                      <div className="grid gap-1 text-xs font-medium sm:col-span-2">
                        Only for these log types (none ticked = all)
                        <div className="flex flex-wrap gap-3">
                          {visibleKinds(s).map((k) => (
                            <label key={k.key} className="flex items-center gap-1.5 font-normal">
                              <Checkbox
                                checked={(f.kinds || []).includes(k.key)}
                                onCheckedChange={(c) => upd(f.id, { kinds: c === true ? [...(f.kinds || []), k.key] : (f.kinds || []).filter((x) => x !== k.key) })}
                              />
                              {k.label}
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-muted-foreground sm:col-span-2">Stored as “{f.key}”. Renaming the label keeps the saved values.</p>
                  </div>
                )}
              </div>
            )}
          />
          <Button size="sm" variant="outline" className="justify-self-start" onClick={add}>
            <Plus className="h-4 w-4" /> Add field to {ENTITY_LABELS[entity].toLowerCase()}
          </Button>
        </div>
      </div>
    </SectionShell>
  );
}
