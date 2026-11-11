"use client";

/**
 * APD customization (Admin → APD Customization). Stored in apd_settings, one row per section.
 * Anything not saved yet falls back to the built-in defaults, so the module works before an admin
 * changes anything.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DEFAULT_SETTINGS } from "./defaults";
import type { ApdSettings, Choice, CustomFieldDef, Entity, KindDef, LayoutEntry, ListKey, SettingsSection } from "./types";

let cache: ApdSettings | null = null;
let inflight: Promise<ApdSettings> | null = null;
const listeners = new Set<(s: ApdSettings) => void>();

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

/** Keep saved order, then add any built-in entries the saved copy doesn't know about yet. */
function mergeLayout<K extends string>(saved: LayoutEntry<K>[] | undefined, defaults: LayoutEntry<K>[]): LayoutEntry<K>[] {
  if (!Array.isArray(saved) || !saved.length) return clone(defaults);
  const known = new Set(defaults.map((d) => d.key));
  const out = saved.filter((s) => known.has(s.key));
  for (const d of defaults) if (!out.some((o) => o.key === d.key)) out.push(clone(d));
  return out;
}

function merge(rows: { key: string; value: unknown }[]): ApdSettings {
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<ApdSettings>;
  const out = clone(DEFAULT_SETTINGS);
  if (saved.lists && typeof saved.lists === "object") {
    for (const key of Object.keys(out.lists) as ListKey[]) {
      const list = (saved.lists as Record<string, Choice[]>)[key];
      if (Array.isArray(list) && list.length) out.lists[key] = list;
    }
  }
  if (Array.isArray(saved.kinds) && saved.kinds.length) {
    const kinds = saved.kinds as KindDef[];
    for (const d of out.kinds) if (!kinds.some((x) => x.key === d.key)) kinds.push(d);
    out.kinds = kinds;
  }
  if (Array.isArray(saved.fields)) out.fields = saved.fields as CustomFieldDef[];
  out.tabs = mergeLayout(saved.tabs, out.tabs);
  out.widgets = mergeLayout(saved.widgets, out.widgets);
  if (saved.health) out.health = { ...out.health, ...saved.health, weights: { ...out.health.weights, ...(saved.health.weights || {}) } };
  if (saved.ai) out.ai = { ...out.ai, ...saved.ai, features: { ...out.ai.features, ...(saved.ai.features || {}) } };
  if (Array.isArray(saved.rules)) out.rules = saved.rules;
  return out;
}

export async function loadApdSettings(force = false): Promise<ApdSettings> {
  if (cache && !force) return cache;
  if (inflight && !force) return inflight;
  inflight = (async () => {
    const { data, error } = await supabase.from("apd_settings").select("key, value");
    const next = merge(error ? [] : ((data as { key: string; value: unknown }[]) || []));
    cache = next;
    inflight = null;
    listeners.forEach((l) => l(next));
    return next;
  })();
  return inflight;
}

export async function saveApdSection<S extends SettingsSection>(section: S, value: ApdSettings[S], actor: string | null) {
  const { error } = await supabase
    .from("apd_settings")
    .upsert({ key: section, value, updated_by: actor, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  const base = cache || clone(DEFAULT_SETTINGS);
  cache = { ...base, [section]: value };
  listeners.forEach((l) => l(cache as ApdSettings));
}

export async function resetApdSection(section: SettingsSection, actor: string | null) {
  await saveApdSection(section, clone(DEFAULT_SETTINGS[section]), actor);
}

export function useApdSettings(): ApdSettings {
  const [s, setS] = useState<ApdSettings>(cache || DEFAULT_SETTINGS);
  useEffect(() => {
    listeners.add(setS);
    loadApdSettings().then(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

/* ------------------------------ helpers ------------------------------ */

export function choices(s: ApdSettings, list: ListKey, current?: string | null): Choice[] {
  const all = s.lists[list] || [];
  const visible = all.filter((c) => !c.hidden);
  if (current && !all.some((c) => c.value === current)) return [...visible, { value: current, tone: "gray" }];
  if (current && !visible.some((c) => c.value === current)) return [...visible, ...all.filter((c) => c.value === current)];
  return visible;
}

export function choiceOf(s: ApdSettings, list: ListKey, value: string | null | undefined): Choice | null {
  if (!value) return null;
  return (s.lists[list] || []).find((c) => c.value === value) || { value, tone: "gray" };
}

export function isDone(s: ApdSettings, list: ListKey, value: string | null | undefined): boolean {
  return !!choiceOf(s, list, value)?.done;
}

export function firstChoice(s: ApdSettings, list: ListKey): string | null {
  return choices(s, list)[0]?.value || null;
}

export function customFieldsFor(s: ApdSettings, entity: Entity, kind?: string): CustomFieldDef[] {
  return s.fields.filter((f) => f.entity === entity && !f.hidden && (!kind || !f.kinds?.length || f.kinds.includes(kind)));
}

export function kindOf(s: ApdSettings, key: string): KindDef {
  return s.kinds.find((k) => k.key === key) || { key, label: key, singular: key, tone: "gray", fields: ["owner_name", "due_date", "status"] };
}

export function visibleKinds(s: ApdSettings): KindDef[] {
  return s.kinds.filter((k) => !k.hidden);
}

export function slugKey(label: string, existing: string[]): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "field";
  let key = base;
  let n = 2;
  while (existing.includes(key)) key = `${base}_${n++}`;
  return key;
}
