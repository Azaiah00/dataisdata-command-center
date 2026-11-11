"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Plus, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SortableList } from "../SortableList";
import { SectionShell, uid } from "./shared";
import { AI_FEATURES } from "@/lib/apd/defaults";
import { aiConfigured } from "@/lib/apd/ai";
import type { ApdRule, ApdSettings, HealthSettings } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

const WEIGHTS: { key: keyof HealthSettings["weights"]; label: string }[] = [
  { key: "overdueDeliverable", label: "Each overdue deliverable" },
  { key: "openBlocker", label: "Each open blocker" },
  { key: "overdueAction", label: "Each overdue log item (actions, approvals, dependencies…)" },
  { key: "highRisk", label: "Each open high risk" },
  { key: "unknownEvidence", label: "Each unverified Critical/High fact" },
  { key: "missedKeyDate", label: "Each key date passed without being marked done" },
];

export function HealthPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [h, setH] = useState(s.health);
  const [dirty, setDirty] = useState(false);
  const set = (next: HealthSettings) => {
    setH(next);
    setDirty(true);
  };
  const num = (v: string) => Math.max(0, Math.min(100, Number(v) || 0));
  return (
    <SectionShell section="health" title="Health rules" subtitle="Every project starts at 100 points and loses points for each problem below." value={h} dirty={dirty} actor={actor} onSaved={() => setDirty(false)}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-2">
          <p className="text-sm font-semibold">Points taken off</p>
          {WEIGHTS.map((w) => (
            <label key={w.key} className="flex items-center justify-between gap-3 text-sm">
              {w.label}
              <Input type="number" min={0} max={100} className="h-8 w-20" value={h.weights[w.key]} onChange={(e) => set({ ...h, weights: { ...h.weights, [w.key]: num(e.target.value) } })} />
            </label>
          ))}
        </div>
        <div className="grid content-start gap-2">
          <p className="text-sm font-semibold">Levels</p>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500" />
              On track at or above
            </span>
            <Input type="number" className="h-8 w-20" value={h.greenAt} onChange={(e) => set({ ...h, greenAt: num(e.target.value) })} />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber-500" />
              At risk at or above
            </span>
            <Input type="number" className="h-8 w-20" value={h.amberAt} onChange={(e) => set({ ...h, amberAt: num(e.target.value) })} />
          </label>
          <p className="text-xs text-muted-foreground">Below that is Off track. A project lead can also set health by hand on the project&apos;s Overview (with a reason).</p>
        </div>
      </div>
    </SectionShell>
  );
}

export function AiPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [ai, setAi] = useState(s.ai);
  const [dirty, setDirty] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    aiConfigured().then(setConfigured);
  }, []);
  const set = (next: typeof ai) => {
    setAi(next);
    setDirty(true);
  };
  return (
    <SectionShell section="ai" title="AI assistant" subtitle="AI only ever writes drafts. A person picks what to keep, and every draft is logged in the project's AI history." value={ai} dirty={dirty} actor={actor} onSaved={() => setDirty(false)}>
      <div className="grid gap-5">
        <div className={cn("flex items-start gap-2 rounded-xl p-3 text-sm", configured ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900")}>
          {configured ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>
            {configured === null
              ? "Checking connection…"
              : configured
                ? "Connected — the server has an Anthropic API key."
                : "Not connected. Add ANTHROPIC_API_KEY in Netlify → Site configuration → Environment variables, then redeploy. The key stays on the server."}
          </span>
        </div>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <Switch checked={ai.enabled} onCheckedChange={(c) => set({ ...ai, enabled: c })} /> AI features on
        </label>
        <div className={cn("grid gap-2", !ai.enabled && "pointer-events-none opacity-50")}>
          {AI_FEATURES.map((f) => (
            <label key={f.key} className="flex items-start gap-3 text-sm">
              <Checkbox className="mt-0.5" checked={ai.features[f.key]} onCheckedChange={(c) => set({ ...ai, features: { ...ai.features, [f.key]: c === true } })} />
              <span>
                <span className="font-medium">{f.label}</span>
                <span className="block text-xs text-muted-foreground">{f.description}</span>
              </span>
            </label>
          ))}
        </div>
        <label className="grid gap-1.5 text-sm font-medium">
          Instructions for the AI (house style)
          <Textarea rows={4} value={ai.instructions} onChange={(e) => set({ ...ai, instructions: e.target.value })} />
          <span className="text-xs font-normal text-muted-foreground">The built-in safety rules always apply: no invented facts, no dollar math, no patient information.</span>
        </label>
        <label className="grid gap-1.5 text-sm font-medium sm:max-w-sm">
          Model
          <Input value={ai.model} onChange={(e) => set({ ...ai, model: e.target.value.trim() })} />
          <span className="text-xs font-normal text-muted-foreground">Anthropic model name. Leave as is unless your developer says otherwise.</span>
        </label>
      </div>
    </SectionShell>
  );
}

export function RulesPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [rules, setRules] = useState<ApdRule[]>(s.rules);
  const [dirty, setDirty] = useState(false);
  const set = (next: ApdRule[]) => {
    setRules(next);
    setDirty(true);
  };
  const upd = (id: string, patch: Partial<ApdRule>) => set(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const types = s.lists.apd_type.map((c) => c.value);
  return (
    <SectionShell
      section="rules"
      title="APD process checklist"
      subtitle="What “Check against APD process” looks for. The starter list is a starting point — confirm each item against current CMS guidance and the state's own process, and edit freely."
      value={rules.map((r) => ({ ...r, keywords: r.keywords.map((k) => k.trim()).filter(Boolean) }))}
      dirty={dirty}
      actor={actor}
      onSaved={() => setDirty(false)}
    >
      <SortableList
        items={rules}
        getId={(r) => r.id}
        onReorder={set}
        render={(r, handle) => (
          <div className={cn("grid gap-2 rounded-xl bg-white p-3 ring-1 ring-border", r.hidden && "opacity-50")}>
            <div className="flex flex-wrap items-center gap-2">
              {handle}
              <Input className="h-8 min-w-[12rem] w-auto flex-1 font-medium" value={r.title} onChange={(e) => upd(r.id, { title: e.target.value })} aria-label="Check" />
              <Input className="h-8 w-40 text-xs" placeholder="Citation (optional)" value={r.citation || ""} onChange={(e) => upd(r.id, { citation: e.target.value })} />
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={r.hidden ? "Show" : "Hide"} onClick={() => upd(r.id, { hidden: !r.hidden })}>
                {r.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label="Delete" onClick={() => set(rules.filter((x) => x.id !== r.id))}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <Input className="h-8 text-xs" placeholder="What it means" value={r.description || ""} onChange={(e) => upd(r.id, { description: e.target.value })} />
            <Input className="h-8 text-xs" placeholder="Keywords for the quick scan, comma separated" value={r.keywords.join(", ")} onChange={(e) => upd(r.id, { keywords: e.target.value.split(",").map((k) => k.trimStart()) })} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span className="text-muted-foreground">Applies to:</span>
              {types.map((t) => (
                <label key={t} className="flex items-center gap-1.5">
                  <Checkbox checked={r.apdTypes.includes(t)} onCheckedChange={(c) => upd(r.id, { apdTypes: c === true ? [...r.apdTypes, t] : r.apdTypes.filter((x) => x !== t) })} />
                  {t}
                </label>
              ))}
              {!r.apdTypes.length && <span className="text-muted-foreground">(all types)</span>}
            </div>
          </div>
        )}
      />
      <Button size="sm" variant="outline" className="mt-3" onClick={() => set([...rules, { id: uid(), title: "New check", keywords: [], apdTypes: [] }])}>
        <Plus className="h-4 w-4" /> Add check
      </Button>
    </SectionShell>
  );
}
