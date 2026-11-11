"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ChevronDown, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ApdNav, Card, EmptyNote, Spinner, inputClass } from "@/components/apd/ui";
import { SortableList } from "@/components/apd/SortableList";
import { apdError, deleteRow, loadTemplates, updateRow } from "@/lib/apd/data";
import { choices, useApdSettings, visibleKinds } from "@/lib/apd/settings";
import type { ApdTemplate, TemplateDeliverable, TemplatePhase, TemplateStructure } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;

export default function TemplateBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const s = useApdSettings();
  const { can } = useAccess();
  const ro = !can("apd_templates", "edit");
  const [t, setT] = useState<ApdTemplate | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openD, setOpenD] = useState<string | null>(null);
  const [newRole, setNewRole] = useState("");

  useEffect(() => {
    loadTemplates(true)
      .then((list) => {
        const found = list.find((x) => x.id === id);
        if (!found) setError("Template not found.");
        else setT({ ...found, structure: { ...found.structure, phases: found.structure.phases.map((p) => ({ ...p, id: p.id || uid("p"), deliverables: p.deliverables.map((d) => ({ ...d, id: d.id || uid("d") })) })) } });
      })
      .catch((e) => setError(apdError(e)));
  }, [id]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (error) return <EmptyNote>{error}</EmptyNote>;
  if (!t) return <Spinner />;
  const st = t.structure;

  const patch = (p: Partial<ApdTemplate>) => {
    setT((x) => (x ? { ...x, ...p } : x));
    setDirty(true);
  };
  const setS = (fn: (s: TemplateStructure) => TemplateStructure) => patch({ structure: fn(st) });
  const setPhase = (pid: string, fn: (p: TemplatePhase) => TemplatePhase) => setS((x) => ({ ...x, phases: x.phases.map((p) => (p.id === pid ? fn(p) : p)) }));
  const setDeliv = (pid: string, did: string, fn: (d: TemplateDeliverable) => TemplateDeliverable) => setPhase(pid, (p) => ({ ...p, deliverables: p.deliverables.map((d) => (d.id === did ? fn(d) : d)) }));

  async function save() {
    if (!t) return;
    if (!t.name.trim()) return toast.error("Give the template a name.");
    setSaving(true);
    try {
      await updateRow("template", t.id, { name: t.name.trim(), description: t.description, state: t.state, apd_type: t.apd_type, active: t.active, structure: t.structure });
      setDirty(false);
      toast.success("Template saved. New projects will use it; existing projects are not changed.");
    } catch (e) {
      toast.error(apdError(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!t || !window.confirm(`Delete the template "${t.name}"? Projects already created from it are not affected.`)) return;
    try {
      await deleteRow("template", t.id);
      router.push("/apd/templates");
    } catch (e) {
      toast.error(apdError(e));
    }
  }

  const roles = st.roles;
  const deliverableCount = st.phases.reduce((n, p) => n + p.deliverables.length, 0);

  return (
    <div className="space-y-6 pb-20">
      <ApdNav />
      <Link href="/apd/templates" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
        <ArrowLeft className="h-4 w-4" /> Templates
      </Link>
      <fieldset disabled={ro} className="grid gap-6">
        <Card title="Template details">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Name
              <Input value={t.name} onChange={(e) => patch({ name: e.target.value })} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              State (optional)
              <Input value={t.state || ""} onChange={(e) => patch({ state: e.target.value || null })} placeholder="Any state" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              APD type (optional)
              <select className={inputClass} value={t.apd_type || ""} onChange={(e) => patch({ apd_type: e.target.value || null })}>
                <option value="">Any</option>
                {choices(s, "apd_type", t.apd_type).map((c) => (
                  <option key={c.value}>{c.value}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Description
              <Textarea rows={2} value={t.description || ""} onChange={(e) => patch({ description: e.target.value || null })} />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox checked={t.active} onCheckedChange={(c) => patch({ active: c === true })} /> Offer this template when creating a project
            </label>
          </div>
        </Card>

        <Card title="Roles" subtitle="Used to suggest the owner of each deliverable.">
          <div className="flex flex-wrap gap-2">
            {roles.map((r) => (
              <span key={r} className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">
                {r}
                {!ro && (
                  <button type="button" aria-label={`Remove ${r}`} onClick={() => setS((x) => ({ ...x, roles: x.roles.filter((y) => y !== r) }))}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            ))}
            {!ro && (
              <form
                className="flex gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newRole.trim() && !roles.includes(newRole.trim())) setS((x) => ({ ...x, roles: [...x.roles, newRole.trim()] }));
                  setNewRole("");
                }}
              >
                <Input className="h-8 w-44" placeholder="Add role" value={newRole} onChange={(e) => setNewRole(e.target.value)} list="apd-role-suggest" />
                <datalist id="apd-role-suggest">
                  {s.lists.team_role.map((r) => (
                    <option key={r.value} value={r.value} />
                  ))}
                </datalist>
                <Button size="sm" variant="outline" type="submit">
                  <Plus className="h-4 w-4" />
                </Button>
              </form>
            )}
          </div>
        </Card>

        <Card
          title={`Phases & deliverables (${st.phases.length} phases, ${deliverableCount} deliverables)`}
          subtitle="Drag ⋮⋮ to reorder. Weeks set how long a phase runs; “due week” is counted from the phase start."
          action={
            !ro && (
              <Button size="sm" variant="outline" type="button" onClick={() => setS((x) => ({ ...x, phases: [...x.phases, { id: uid("p"), name: "New phase", weeks: 2, deliverables: [] }] }))}>
                <Plus className="h-4 w-4" /> Phase
              </Button>
            )
          }
        >
          {st.phases.length === 0 && <EmptyNote>No phases yet.</EmptyNote>}
          <SortableList
            items={st.phases}
            getId={(p) => p.id}
            disabled={ro}
            onReorder={(next) => setS((x) => ({ ...x, phases: next }))}
            className="gap-4"
            render={(ph, handle, i) => (
              <div className="grid gap-3 rounded-2xl bg-muted/50 p-3 ring-1 ring-border">
                <div className="flex flex-wrap items-center gap-2">
                  {handle}
                  <span className="text-xs font-bold text-muted-foreground">{i + 1}.</span>
                  <Input className="h-9 min-w-[12rem] w-auto flex-1 bg-white font-semibold" value={ph.name} onChange={(e) => setPhase(ph.id, (p) => ({ ...p, name: e.target.value }))} aria-label="Phase name" />
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">
                    Weeks
                    <Input type="number" min={0} className="h-9 w-16 bg-white" value={ph.weeks ?? ""} onChange={(e) => setPhase(ph.id, (p) => ({ ...p, weeks: e.target.value === "" ? null : Number(e.target.value) }))} />
                  </label>
                  {!ro && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive"
                      aria-label="Delete phase"
                      onClick={() => window.confirm(`Remove the phase "${ph.name}" and its deliverables from the template?`) && setS((x) => ({ ...x, phases: x.phases.filter((p) => p.id !== ph.id) }))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <Input className="h-8 bg-white text-sm" placeholder="Phase description (optional)" value={ph.description || ""} onChange={(e) => setPhase(ph.id, (p) => ({ ...p, description: e.target.value }))} />
                <SortableList
                  items={ph.deliverables}
                  getId={(d) => d.id}
                  disabled={ro}
                  onReorder={(next) => setPhase(ph.id, (p) => ({ ...p, deliverables: next }))}
                  render={(d, h) => (
                    <div className="rounded-xl bg-white p-2 ring-1 ring-border">
                      <div className="flex flex-wrap items-center gap-2">
                        {h}
                        <Input className="h-8 min-w-[10rem] w-auto flex-1" value={d.name} onChange={(e) => setDeliv(ph.id, d.id, (x) => ({ ...x, name: e.target.value }))} aria-label="Deliverable name" />
                        <select className={inputClass + " h-8 w-40 text-xs"} value={d.owner_role || ""} onChange={(e) => setDeliv(ph.id, d.id, (x) => ({ ...x, owner_role: e.target.value }))} aria-label="Owner role">
                          <option value="">Owner role</option>
                          {Array.from(new Set([...roles, d.owner_role || ""].filter(Boolean))).map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                        <label className="flex items-center gap-1 text-xs text-muted-foreground">
                          Due wk
                          <Input type="number" min={0} className="h-8 w-14" value={d.due_week ?? ""} onChange={(e) => setDeliv(ph.id, d.id, (x) => ({ ...x, due_week: e.target.value === "" ? null : Number(e.target.value) }))} />
                        </label>
                        <button type="button" className="text-xs font-semibold text-primary" onClick={() => setOpenD(openD === d.id ? null : d.id)}>
                          {d.checklist.length} checks <ChevronDown className={cn("inline h-3 w-3 transition-transform", openD === d.id && "rotate-180")} />
                        </button>
                        {!ro && (
                          <button type="button" aria-label="Remove deliverable" className="text-muted-foreground hover:text-destructive" onClick={() => setPhase(ph.id, (p) => ({ ...p, deliverables: p.deliverables.filter((x) => x.id !== d.id) }))}>
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      {openD === d.id && (
                        <div className="mt-2 grid gap-2 pl-8">
                          <Input className="h-8 text-sm" placeholder="Description (optional)" value={d.description || ""} onChange={(e) => setDeliv(ph.id, d.id, (x) => ({ ...x, description: e.target.value }))} />
                          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                            Checklist — one item per line
                            <Textarea
                              rows={4}
                              className="text-sm"
                              value={d.checklist.join("\n")}
                              onChange={(e) => setDeliv(ph.id, d.id, (x) => ({ ...x, checklist: e.target.value.split("\n") }))}
                              onBlur={() => setDeliv(ph.id, d.id, (x) => ({ ...x, checklist: x.checklist.map((c) => c.trim()).filter(Boolean) }))}
                            />
                          </label>
                          <label className="flex items-center gap-2 text-xs font-medium">
                            <Checkbox checked={!!d.requires_approval} onCheckedChange={(c) => setDeliv(ph.id, d.id, (x) => ({ ...x, requires_approval: c === true }))} /> Needs formal approval
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                />
                {!ro && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="justify-self-start"
                    onClick={() => setPhase(ph.id, (p) => ({ ...p, deliverables: [...p.deliverables, { id: uid("d"), name: "New deliverable", checklist: [], due_week: p.weeks || null }] }))}
                  >
                    <Plus className="h-4 w-4" /> Deliverable
                  </Button>
                )}
              </div>
            )}
          />
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Key dates"
            subtitle="Labels only — dates are entered on each project."
            action={!ro && <Button size="sm" variant="outline" type="button" onClick={() => setS((x) => ({ ...x, key_dates: [...x.key_dates, { label: "" }] }))}><Plus className="h-4 w-4" /></Button>}
          >
            <div className="grid gap-2">
              {st.key_dates.map((k, i) => (
                <div key={i} className="flex gap-2">
                  <Input className="h-8" value={k.label} onChange={(e) => setS((x) => ({ ...x, key_dates: x.key_dates.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) }))} aria-label="Key date" />
                  <select className={inputClass + " h-8 w-36 text-xs"} value={k.kind || ""} onChange={(e) => setS((x) => ({ ...x, key_dates: x.key_dates.map((y, j) => (j === i ? { ...y, kind: e.target.value } : y)) }))} aria-label="Type">
                    <option value="">Type</option>
                    {choices(s, "key_date_kind", k.kind).map((c) => (
                      <option key={c.value}>{c.value}</option>
                    ))}
                  </select>
                  {!ro && (
                    <button type="button" aria-label="Remove" className="text-muted-foreground hover:text-destructive" onClick={() => setS((x) => ({ ...x, key_dates: x.key_dates.filter((_, j) => j !== i) }))}>
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
          <Card
            title="Starter log items"
            subtitle="Risks, actions and dependencies every project of this kind starts with."
            action={!ro && <Button size="sm" variant="outline" type="button" onClick={() => setS((x) => ({ ...x, items: [...x.items, { kind: "risk", title: "" }] }))}><Plus className="h-4 w-4" /></Button>}
          >
            <div className="grid gap-2">
              {st.items.map((it, i) => (
                <div key={i} className="flex gap-2">
                  <select className={inputClass + " h-8 w-32 text-xs"} value={it.kind} onChange={(e) => setS((x) => ({ ...x, items: x.items.map((y, j) => (j === i ? { ...y, kind: e.target.value } : y)) }))} aria-label="Kind">
                    {visibleKinds(s).map((k) => (
                      <option key={k.key} value={k.key}>
                        {k.singular}
                      </option>
                    ))}
                  </select>
                  <Input className="h-8" value={it.title} onChange={(e) => setS((x) => ({ ...x, items: x.items.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)) }))} aria-label="Title" />
                  {!ro && (
                    <button type="button" aria-label="Remove" className="text-muted-foreground hover:text-destructive" onClick={() => setS((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))}>
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card
          title="Starter evidence questions"
          subtitle="Facts every project must confirm. They start as “Unknown” in each new project's evidence log."
          action={!ro && <Button size="sm" variant="outline" type="button" onClick={() => setS((x) => ({ ...x, evidence: [...x.evidence, { claim: "" }] }))}><Plus className="h-4 w-4" /></Button>}
        >
          <div className="grid gap-2">
            {st.evidence.map((ev, i) => (
              <div key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
                <Input className="h-8 min-w-[14rem] w-auto flex-1" value={ev.claim} onChange={(e) => setS((x) => ({ ...x, evidence: x.evidence.map((y, j) => (j === i ? { ...y, claim: e.target.value } : y)) }))} aria-label="Fact to confirm" />
                <select className={inputClass + " h-8 w-40 text-xs"} value={ev.category || ""} onChange={(e) => setS((x) => ({ ...x, evidence: x.evidence.map((y, j) => (j === i ? { ...y, category: e.target.value } : y)) }))} aria-label="Category">
                  <option value="">Category</option>
                  {choices(s, "evidence_category", ev.category).map((c) => (
                    <option key={c.value}>{c.value}</option>
                  ))}
                </select>
                <select className={inputClass + " h-8 w-28 text-xs"} value={ev.importance || ""} onChange={(e) => setS((x) => ({ ...x, evidence: x.evidence.map((y, j) => (j === i ? { ...y, importance: e.target.value } : y)) }))} aria-label="Importance">
                  <option value="">Importance</option>
                  {choices(s, "priority", ev.importance).map((c) => (
                    <option key={c.value}>{c.value}</option>
                  ))}
                </select>
                {!ro && (
                  <button type="button" aria-label="Remove" className="text-muted-foreground hover:text-destructive" onClick={() => setS((x) => ({ ...x, evidence: x.evidence.filter((_, j) => j !== i) }))}>
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </fieldset>

      {!ro && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white/95 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
            <span className="text-sm text-muted-foreground">{dirty ? "Unsaved changes" : "All changes saved"}</span>
            <div className="flex gap-2">
              {can("apd_templates", "delete") && (
                <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={remove}>
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              )}
              <Button onClick={save} disabled={saving || !dirty}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save template
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
