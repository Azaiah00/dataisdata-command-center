"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Plus, Sparkles } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/innovation/ui";
import { ApdNav, ApdSetupNotice, EmptyNote, Spinner, ToneBadge, useActor } from "@/components/apd/ui";
import { apdError, fmtDate, insertRow, loadTemplates } from "@/lib/apd/data";
import { STARTER_TEMPLATE_NAME, starterStructure } from "@/lib/apd/defaults";
import type { ApdTemplate } from "@/lib/apd/types";

export default function ApdTemplatesPage() {
  const router = useRouter();
  const actor = useActor();
  const { can } = useAccess();
  const [list, setList] = useState<ApdTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    loadTemplates(true)
      .then(setList)
      .catch((e) => setError(apdError(e)));
  useEffect(() => {
    load();
  }, []);

  async function create(kind: "blank" | "starter" | ApdTemplate) {
    try {
      const row =
        kind === "blank"
          ? { name: "New template", structure: { phases: [], key_dates: [], evidence: [], items: [], roles: [] } }
          : kind === "starter"
            ? { name: STARTER_TEMPLATE_NAME, description: "Six phases from discovery to CMS approval and updates, with starter checklists, evidence questions and risks.", state: "Virginia", structure: starterStructure() }
            : { name: `${kind.name} (copy)`, description: kind.description, state: kind.state, apd_type: kind.apd_type, structure: kind.structure };
      const t = await insertRow<ApdTemplate>("template", { ...row, created_by: actor });
      router.push(`/apd/templates/${t.id}`);
    } catch (e) {
      toast.error(apdError(e));
    }
  }

  const canCreate = can("apd_templates", "create");
  return (
    <div className="space-y-6">
      <ApdNav />
      <div data-tour="apd-templates">
      <PageTitle
        title="APD Templates"
        subtitle="Reusable starting points for new APD projects in Virginia or any other state: phases, deliverables, checklists, roles, key dates, starter evidence questions and risks."
        actions={
          canCreate && (
            <>
              <Button variant="outline" className="h-10" onClick={() => create("starter")}>
                <Sparkles className="h-4 w-4" /> Add starter template
              </Button>
              <Button className="h-10" onClick={() => create("blank")}>
                <Plus className="h-4 w-4" /> Blank template
              </Button>
            </>
          )
        }
      />
      </div>
      <ApdSetupNotice />
      <p className="text-sm text-muted-foreground">Tip: any project can also be saved as a template from its page (“Save as template”), so what worked once becomes the starting point next time.</p>
      {error ? (
        <EmptyNote>{error}</EmptyNote>
      ) : !list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyNote>No templates yet. Add the starter template to begin.</EmptyNote>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <div key={t.id} className="grid content-start gap-3 rounded-3xl bg-white p-5 shadow-md">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/apd/templates/${t.id}`} className="text-lg font-bold leading-snug text-[#1e2c40] hover:underline">
                  {t.name}
                </Link>
                {!t.active && <ToneBadge>Hidden</ToneBadge>}
              </div>
              {t.description && <p className="text-sm text-muted-foreground">{t.description}</p>}
              <p className="text-xs font-semibold text-muted-foreground">
                {t.structure.phases.length} phases · {t.structure.phases.reduce((n, p) => n + p.deliverables.length, 0)} deliverables · {t.structure.evidence.length} evidence questions
                {t.state ? ` · ${t.state}` : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/apd/templates/${t.id}`}>
                  <Button size="sm" variant="outline">
                    {can("apd_templates", "edit") ? "Edit" : "View"}
                  </Button>
                </Link>
                {canCreate && (
                  <Button size="sm" variant="ghost" onClick={() => create(t)}>
                    <Copy className="h-4 w-4" /> Duplicate
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">Updated {fmtDate(t.updated_at)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
