"use client";

/**
 * One add/edit form for every APD record type. Built-in fields come from CORE_FIELDS; fields an
 * admin adds in APD Customization are appended automatically, so new fields need no code.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { choices } from "@/lib/apd/settings";
import type { ApdSettings, CustomFieldDef, FieldSpec } from "@/lib/apd/types";
import { inputClass } from "./ui";

export type RefOptions = Record<string, { value: string; label: string }[]>;

export function customToSpec(f: CustomFieldDef): FieldSpec {
  return { key: f.key, label: f.label, type: f.type, options: f.options, help: f.help, custom: true, wide: f.type === "textarea" };
}

const CUSTOM = "custom.";

export function RecordDialog({
  open,
  onOpenChange,
  title,
  description,
  fields,
  initial,
  settings,
  refs = {},
  people = [],
  onSave,
  onDelete,
  saveLabel = "Save",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  fields: FieldSpec[];
  initial: Record<string, unknown> & { custom?: Record<string, unknown> | null };
  settings: ApdSettings;
  refs?: RefOptions;
  people?: string[];
  onSave: (core: Record<string, unknown>, custom: Record<string, unknown>) => Promise<void>;
  onDelete?: () => Promise<void>;
  saveLabel?: string;
  children?: React.ReactNode;
}) {
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const listId = useMemo(() => `apd-people-${Math.random().toString(36).slice(2, 8)}`, []);

  // Load the record's values each time the dialog opens (not on every parent re-render).
  const latest = useRef({ fields, initial });
  latest.current = { fields, initial };
  useEffect(() => {
    if (!open) return;
    const { fields: fs, initial: init } = latest.current;
    const v: Record<string, unknown> = {};
    for (const f of fs) v[f.custom ? CUSTOM + f.key : f.key] = f.custom ? init.custom?.[f.key] ?? null : init[f.key] ?? null;
    setValues(v);
  }, [open]);

  const set = (k: string, v: unknown) => setValues((p) => ({ ...p, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    for (const f of fields) {
      const v = values[f.custom ? CUSTOM + f.key : f.key];
      if (f.required && (v === null || v === undefined || String(v).trim() === "")) {
        toast.error(`${f.label} is required.`);
        return;
      }
    }
    const core: Record<string, unknown> = {};
    const custom: Record<string, unknown> = { ...(initial.custom || {}) };
    for (const [k, v] of Object.entries(values)) {
      if (k.startsWith(CUSTOM)) custom[k.slice(CUSTOM.length)] = v;
      else core[k] = typeof v === "string" ? v.trim() || null : v;
    }
    setBusy(true);
    try {
      await onSave(core, custom);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!onDelete) return;
    if (!window.confirm("Delete this for good? This can't be undone.")) return;
    setBusy(true);
    try {
      await onDelete();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <datalist id={listId}>
            {people.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map((f) => {
              const key = f.custom ? CUSTOM + f.key : f.key;
              const v = values[key];
              const id = `apd-f-${key}`;
              const label = (
                <span>
                  {f.label}
                  {f.required && <span className="text-destructive"> *</span>}
                  {f.custom && <span className="ml-1.5 rounded bg-secondary px-1 py-px text-[10px] font-semibold text-primary">custom</span>}
                </span>
              );
              if (f.type === "checkbox") {
                return (
                  <label key={key} htmlFor={id} className={cn("flex items-center gap-2 text-sm font-medium", f.wide && "sm:col-span-2")}>
                    <Checkbox id={id} checked={!!v} onCheckedChange={(c) => set(key, c === true)} />
                    {label}
                  </label>
                );
              }
              let control: React.ReactNode;
              if (f.type === "textarea") {
                control = <Textarea id={id} rows={f.key === "notes" ? 6 : 3} value={(v as string) ?? ""} onChange={(e) => set(key, e.target.value)} />;
              } else if (f.type === "select" || f.type === "ref") {
                const opts =
                  f.type === "ref"
                    ? refs[f.ref || ""] || []
                    : f.list
                      ? choices(settings, f.list, v as string).map((c) => ({ value: c.value, label: c.value }))
                      : (f.options || []).map((o) => ({ value: o, label: o }));
                control = (
                  <select id={id} className={inputClass} value={(v as string) ?? ""} onChange={(e) => set(key, e.target.value || null)}>
                    <option value="">—</option>
                    {opts.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                    {v && !opts.some((o) => o.value === v) ? <option value={v as string}>{String(v)}</option> : null}
                  </select>
                );
              } else {
                const numeric = f.type === "number" || f.type === "currency";
                control = (
                  <Input
                    id={id}
                    type={numeric ? "number" : f.type === "date" ? "date" : f.type === "url" ? "url" : "text"}
                    step={numeric ? "any" : undefined}
                    list={f.type === "person" ? listId : undefined}
                    value={(v as string | number | null) ?? ""}
                    onChange={(e) => set(key, numeric ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)}
                    placeholder={f.type === "url" ? "https://" : f.type === "person" ? "Type or pick a name" : undefined}
                  />
                );
              }
              return (
                <label key={key} htmlFor={id} className={cn("grid content-start gap-1.5 text-sm font-medium", f.wide && "sm:col-span-2")}>
                  {label}
                  {control}
                  {f.help && <span className="text-xs font-normal text-muted-foreground">{f.help}</span>}
                </label>
              );
            })}
          </div>
          {children}
          <DialogFooter className="gap-2 sm:justify-between">
            {onDelete ? (
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={remove} disabled={busy}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} {saveLabel}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Display a custom field value in a table/card. */
export function formatCustom(f: CustomFieldDef, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (f.type === "checkbox") return v ? "Yes" : "No";
  if (f.type === "currency") return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(v) || 0);
  return String(v);
}
