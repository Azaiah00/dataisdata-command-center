"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Loader2, Plus, X } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PageTitle } from "@/components/innovation/ui";
import { ApdNav, ApdSetupNotice, Card, EmptyNote, inputClass, useActor } from "@/components/apd/ui";
import { supabase } from "@/lib/supabase";
import { apdError, createProjectFromTemplate, insertRow, loadTemplates } from "@/lib/apd/data";
import { choices, firstChoice, useApdSettings } from "@/lib/apd/settings";
import { STARTER_TEMPLATE_NAME, starterStructure } from "@/lib/apd/defaults";
import type { ApdTemplate } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

type Opt = { id: string; name: string; account_id?: string | null };

/** Pre-filled when the page is opened from an engagement ("New APD project" on its APD Programs card). */
function fromUrl(key: string): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get(key) || "";
}

export default function NewApdProjectPage() {
  const s = useApdSettings();
  const router = useRouter();
  const actor = useActor();
  const { can } = useAccess();
  const [templates, setTemplates] = useState<ApdTemplate[] | null>(null);
  const [templateId, setTemplateId] = useState<string>("");
  const [accounts, setAccounts] = useState<Opt[]>([]);
  const [engagements, setEngagements] = useState<Opt[]>([]);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    name: "",
    state: "Virginia",
    agency_name: "",
    client_type: "",
    apd_type: "",
    status: "",
    owner_name: actor || "",
    start_date: "",
    target_date: "",
    federal_fiscal_year: "",
    account_id: "",
    engagement_id: "",
    summary: "",
  });
  const [dates, setDates] = useState<{ label: string; kind: string; date: string }[]>([]);

  function pick(t: ApdTemplate | null) {
    setTemplateId(t?.id || "");
    setDates((t?.structure.key_dates || []).map((k) => ({ label: k.label, kind: k.kind || "", date: "" })));
    if (t?.apd_type) setF((p) => ({ ...p, apd_type: t.apd_type || p.apd_type }));
    if (t?.state) setF((p) => ({ ...p, state: t.state || p.state }));
  }

  useEffect(() => {
    loadTemplates(false)
      .then((t) => {
        setTemplates(t);
        if (t[0]) pick(t[0]);
      })
      .catch(() => setTemplates([]));
    supabase.from("accounts").select("id, name").order("name").then(({ data }) => setAccounts((data as Opt[]) || []));
    supabase
      .from("engagements")
      .select("id, name, account_id")
      .order("name")
      .then(({ data }) => {
        const list = (data as Opt[]) || [];
        setEngagements(list);
        // Opened from an engagement: use its name and account as the starting point.
        const eng = list.find((e) => e.id === fromUrl("engagement"));
        if (eng) setF((p) => ({ ...p, name: p.name || eng.name, engagement_id: eng.id, account_id: p.account_id || fromUrl("account") || eng.account_id || "" }));
      });
  }, []);

  // Defaults come from the editable lists until the person picks something.
  const eff = { ...f, client_type: f.client_type || firstChoice(s, "client_type") || "", status: f.status || firstChoice(s, "project_status") || "" };

  async function createStarter() {
    try {
      const t = await insertRow<ApdTemplate>("template", {
        name: STARTER_TEMPLATE_NAME,
        description: "Six phases from discovery to CMS approval and updates, with starter checklists, evidence questions and risks. Edit it to match how you work.",
        state: "Virginia",
        apd_type: null,
        structure: starterStructure(),
        created_by: actor,
      });
      const list = await loadTemplates(false);
      setTemplates(list);
      pick(list.find((x) => x.id === t.id) || null);
      toast.success("Starter template added.");
    } catch (e) {
      toast.error(apdError(e));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return toast.error("Give the project a name.");
    setBusy(true);
    try {
      const template = templates?.find((t) => t.id === templateId) || null;
      const nul = (v: string) => v.trim() || null;
      const id = await createProjectFromTemplate(
        {
          name: f.name.trim(),
          state: nul(f.state),
          agency_name: nul(f.agency_name),
          client_type: nul(eff.client_type),
          apd_type: nul(f.apd_type),
          status: nul(eff.status),
          owner_name: nul(f.owner_name),
          start_date: nul(f.start_date),
          target_date: nul(f.target_date),
          federal_fiscal_year: nul(f.federal_fiscal_year),
          account_id: nul(f.account_id),
          engagement_id: nul(f.engagement_id),
          summary: nul(f.summary),
          keyDates: dates.map((d) => ({ label: d.label, kind: d.kind || null, date: d.date || null })),
        },
        template,
        s,
        actor
      );
      toast.success("Project created.");
      router.push(`/apd/${id}`);
    } catch (err) {
      toast.error(apdError(err));
      setBusy(false);
    }
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const engOpts = engagements.filter((x) => !f.account_id || !x.account_id || x.account_id === f.account_id);
  const field = (label: string, node: React.ReactNode, wide?: boolean, help?: string) => (
    <label className={cn("grid content-start gap-1.5 text-sm font-medium", wide && "sm:col-span-2")}>
      {label}
      {node}
      {help && <span className="text-xs font-normal text-muted-foreground">{help}</span>}
    </label>
  );

  return (
    <div className="space-y-6">
      <ApdNav />
      <Link href={f.engagement_id ? `/engagements/${f.engagement_id}` : "/apd"} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
        <ArrowLeft className="h-4 w-4" /> {f.engagement_id ? "Back to the engagement" : "APD Projects"}
      </Link>
      <PageTitle title="New APD project" subtitle="Pick a template, fill in what you know today and add the key dates. Everything can be changed later." />
      <ApdSetupNotice />
      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-6">
          <Card tour="apd-new-template" title="1. Template" subtitle="Phases, deliverables, checklists, starter evidence questions and risks are copied from the template.">
            {templates === null ? (
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {templates.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => pick(t)}
                    className={cn("rounded-2xl p-4 text-left ring-1 transition", templateId === t.id ? "bg-secondary ring-primary" : "bg-white ring-border hover:bg-muted")}
                  >
                    <p className="flex items-center gap-1.5 font-semibold text-[#1e2c40]">
                      {templateId === t.id && <CheckCircle2 className="h-4 w-4 text-primary" />} {t.name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t.structure.phases.length} phases · {t.structure.phases.reduce((n, p) => n + p.deliverables.length, 0)} deliverables
                      {t.state ? ` · ${t.state}` : ""}
                    </p>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => pick(null)}
                  className={cn("rounded-2xl p-4 text-left ring-1 transition", templateId === "" ? "bg-secondary ring-primary" : "bg-white ring-border hover:bg-muted")}
                >
                  <p className="font-semibold text-[#1e2c40]">Blank project</p>
                  <p className="mt-1 text-xs text-muted-foreground">Start empty and add phases yourself.</p>
                </button>
                {templates.length === 0 && can("apd_templates", "create") && (
                  <div className="sm:col-span-2">
                    <EmptyNote>
                      No templates yet.{" "}
                      <button type="button" className="font-semibold text-primary underline" onClick={createStarter}>
                        Add the starter Medicaid APD template
                      </button>{" "}
                      (you can edit it in Templates).
                    </EmptyNote>
                  </div>
                )}
              </div>
            )}
          </Card>
          <Card title="2. Project details">
            <div className="grid gap-4 sm:grid-cols-2">
              {field("Project name *", <Input value={f.name} onChange={set("name")} placeholder="e.g. Virginia MES Module IAPD" />, true)}
              {field("State", <Input value={f.state} onChange={set("state")} />)}
              {field("Agency", <Input value={f.agency_name} onChange={set("agency_name")} placeholder="State Medicaid agency" />)}
              {field(
                "Client relationship",
                <select className={inputClass} value={eff.client_type} onChange={set("client_type")}>
                  <option value="">—</option>
                  {choices(s, "client_type").map((c) => (
                    <option key={c.value}>{c.value}</option>
                  ))}
                </select>
              )}
              {field(
                "APD type",
                <select className={inputClass} value={f.apd_type} onChange={set("apd_type")}>
                  <option value="">Not sure yet</option>
                  {choices(s, "apd_type", f.apd_type).map((c) => (
                    <option key={c.value}>{c.value}</option>
                  ))}
                </select>,
                false,
                "Not sure yet? Leave it blank and set it later."
              )}
              {field(
                "Status",
                <select className={inputClass} value={eff.status} onChange={set("status")}>
                  {choices(s, "project_status").map((c) => (
                    <option key={c.value}>{c.value}</option>
                  ))}
                </select>
              )}
              {field("Project lead", <Input value={f.owner_name} onChange={set("owner_name")} />)}
              {field("Start date", <Input type="date" value={f.start_date} onChange={set("start_date")} />, false, "Phase and deliverable due dates are worked out from this.")}
              {field("Target completion", <Input type="date" value={f.target_date} onChange={set("target_date")} />)}
              {field("Federal fiscal year(s)", <Input value={f.federal_fiscal_year} onChange={set("federal_fiscal_year")} placeholder="e.g. FFY 2027" />)}
              {field(
                "CRM account",
                <select className={inputClass} value={f.account_id} onChange={set("account_id")}>
                  <option value="">—</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
              {field(
                "Engagement",
                <select className={inputClass} value={f.engagement_id} onChange={set("engagement_id")}>
                  <option value="">—</option>
                  {engOpts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
              {field("Summary", <Textarea rows={3} value={f.summary} onChange={set("summary")} />, true)}
            </div>
          </Card>
        </div>
        <div className="grid content-start gap-6">
          <Card title="3. Key dates" subtitle="Enter what you know; leave the rest blank and fill it in later.">
            <div className="grid gap-3">
              {dates.map((d, i) => (
                <div key={i} className="grid gap-1.5 rounded-2xl bg-muted/50 p-3">
                  <div className="flex items-center gap-2">
                    <Input className="h-9 bg-white" value={d.label} onChange={(e) => setDates((p) => p.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} aria-label="Key date name" />
                    <button type="button" className="text-muted-foreground hover:text-destructive" aria-label="Remove date" onClick={() => setDates((p) => p.filter((_, j) => j !== i))}>
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" className="h-9 bg-white" value={d.date} onChange={(e) => setDates((p) => p.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} aria-label="Date" />
                    <select className={inputClass + " h-9"} value={d.kind} onChange={(e) => setDates((p) => p.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)))} aria-label="Type">
                      <option value="">Type</option>
                      {choices(s, "key_date_kind", d.kind).map((c) => (
                        <option key={c.value}>{c.value}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setDates((p) => [...p, { label: "", kind: "", date: "" }])}>
                <Plus className="h-4 w-4" /> Add a date
              </Button>
            </div>
          </Card>
          <Button type="submit" className="h-11" disabled={busy || !can("apd_projects", "create")}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create project
          </Button>
        </div>
      </form>
    </div>
  );
}
