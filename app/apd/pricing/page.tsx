"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Lock, Plus } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/innovation/ui";
import { ApdNav, ApdSetupNotice, Card, ChoiceBadge, EmptyNote, Spinner, inputClass, useActor } from "@/components/apd/ui";
import { RecordDialog, customToSpec, formatCustom } from "@/components/apd/RecordDialog";
import { CORE_FIELDS } from "@/lib/apd/defaults";
import { apdError, deleteRow, fmtDate, insertRow, loadPortfolio, logApd, money, updateRow, type Portfolio } from "@/lib/apd/data";
import { choices, customFieldsFor, useApdSettings } from "@/lib/apd/settings";
import type { ApdPricingNote, FieldSpec } from "@/lib/apd/types";

export default function ApdPricingPage() {
  const s = useApdSettings();
  const actor = useActor();
  const { can } = useAccess();
  const [data, setData] = useState<Portfolio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState("");
  const [edit, setEdit] = useState<ApdPricingNote | "new" | null>(null);

  const load = () =>
    loadPortfolio(true)
      .then(setData)
      .catch((e) => setError(apdError(e)));
  useEffect(() => {
    load();
  }, []);

  const notes = useMemo(() => (data?.pricing || []).filter((n) => !projectId || n.project_id === projectId).sort((a, c) => (a.due_date || "9999").localeCompare(c.due_date || "9999")), [data, projectId]);
  const custom = customFieldsFor(s, "pricing");
  const extra = custom.filter((f) => f.showInTable);
  const fields: FieldSpec[] = [{ key: "project_id", label: "Project", type: "ref", ref: "projects", required: true, wide: true }, ...CORE_FIELDS.pricing, ...custom.map(customToSpec)];
  const totals = choices(s, "pricing_status").map((c) => ({ c, total: notes.filter((n) => n.status === c.value).reduce((t, n) => t + (Number(n.amount) || 0), 0) }));
  const pname = (id: string) => data?.projects.find((p) => p.id === id)?.name || "—";

  return (
    <div className="space-y-6">
      <ApdNav />
      <div data-tour="apd-pricing">
      <PageTitle
        title="APD Pricing & Payments"
        subtitle="Rates, payment terms, milestone payments and invoices for APD projects. Totals are simple sums of what's entered here."
        actions={
          <>
            <select className={inputClass + " h-10 w-auto"} value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
              <option value="">All projects</option>
              {data?.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {can("apd_pricing", "create") && (
              <Button className="h-10" onClick={() => setEdit("new")} disabled={!data?.projects.length}>
                <Plus className="h-4 w-4" /> Add note
              </Button>
            )}
          </>
        }
      />
      </div>
      <ApdSetupNotice />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {totals.map(({ c, total }) => (
          <div key={c.value} className="rounded-3xl bg-white p-4 shadow-md">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{c.value}</p>
            <p className="mt-1 text-xl font-bold">{money(total)}</p>
          </div>
        ))}
      </div>
      <Card title={<span className="flex items-center gap-1.5"><Lock className="h-4 w-4 text-muted-foreground" /> Notes</span>} subtitle="Sensitive. Never sent to AI.">
        {error ? (
          <EmptyNote>{error}</EmptyNote>
        ) : !data ? (
          <Spinner />
        ) : notes.length === 0 ? (
          <EmptyNote>No pricing or payment notes yet.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Project</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Date</th>
                  {extra.map((f) => (
                    <th key={f.id} className="py-2 pr-3">
                      {f.label}
                    </th>
                  ))}
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((n) => (
                  <tr key={n.id} className="border-t border-border align-top">
                    <td className="py-2 pr-3">
                      <button type="button" className="text-left font-medium text-[#1e2c40]" onClick={() => can("apd_pricing", "edit") && setEdit(n)}>
                        {n.title}
                      </button>
                      {n.notes && <span className="block max-w-sm truncate text-xs text-muted-foreground">{n.notes}</span>}
                    </td>
                    <td className="py-2 pr-3">
                      <Link href={`/apd/${n.project_id}?tab=pricing`} className="text-primary hover:underline">
                        {pname(n.project_id)}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      <ChoiceBadge s={s} list="pricing_kind" value={n.kind} />
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3">{fmtDate(n.due_date)}</td>
                    {extra.map((f) => (
                      <td key={f.id} className="py-2 pr-3">
                        {formatCustom(f, n.custom?.[f.key])}
                      </td>
                    ))}
                    <td className="py-2 pr-3 text-right font-semibold">{n.amount !== null ? money(n.amount) : "—"}</td>
                    <td className="py-2">
                      <ChoiceBadge s={s} list="pricing_status" value={n.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {edit && data && (
        <RecordDialog
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          title={edit === "new" ? "Add pricing / payment note" : edit.title}
          fields={fields}
          initial={(edit === "new" ? { project_id: projectId || data.projects[0]?.id, title: "", custom: {} } : edit) as unknown as Record<string, unknown>}
          settings={s}
          refs={{ projects: data.projects.map((p) => ({ value: p.id, label: p.name })) }}
          onSave={async (core, customVals) => {
            if (edit === "new") {
              await insertRow("pricing", { ...core, custom: customVals, created_by: actor });
              await logApd(core.project_id as string, `Pricing note added: ${core.title}`, actor);
            } else {
              await updateRow("pricing", edit.id, { ...core, custom: customVals });
            }
            await load();
          }}
          onDelete={
            edit !== "new" && can("apd_pricing", "delete")
              ? async () => {
                  await deleteRow("pricing", edit.id);
                  await load();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
