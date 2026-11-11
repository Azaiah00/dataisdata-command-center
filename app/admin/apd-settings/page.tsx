"use client";

import { useState } from "react";
import { BookCheck, Columns3, HeartPulse, ListChecks, Rows3, Sparkles, TextCursorInput } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { PageTitle } from "@/components/innovation/ui";
import { ApdNav, ApdSetupNotice, EmptyNote, useActor } from "@/components/apd/ui";
import { ListsPanel } from "@/components/apd/settings/ListsPanel";
import { FieldsPanel } from "@/components/apd/settings/FieldsPanel";
import { KindsPanel } from "@/components/apd/settings/KindsPanel";
import { TabsLayoutPanel, WidgetsLayoutPanel } from "@/components/apd/settings/LayoutPanel";
import { AiPanel, HealthPanel, RulesPanel } from "@/components/apd/settings/HealthAiPanels";
import { useApdSettings } from "@/lib/apd/settings";
import { cn } from "@/lib/utils";

/** Panels keep their own draft; a new key (after a save or a fresh load) starts them from the saved settings. */
const k = (v: unknown) => JSON.stringify(v);

const SECTIONS = [
  { key: "lists", label: "Dropdown lists", icon: ListChecks },
  { key: "fields", label: "Custom fields", icon: TextCursorInput },
  { key: "kinds", label: "Log types", icon: Rows3 },
  { key: "layout", label: "Layout", icon: Columns3 },
  { key: "health", label: "Health rules", icon: HeartPulse },
  { key: "ai", label: "AI", icon: Sparkles },
  { key: "rules", label: "APD checklist", icon: BookCheck },
] as const;

/**
 * Owner/Admin customization for APD Programs. Everything here is stored as data (apd_settings),
 * so Tony can change lists, fields, layout, health rules and AI behaviour without a code change.
 */
export default function ApdSettingsPage() {
  const s = useApdSettings();
  const actor = useActor();
  const { isAdmin } = useAccess();
  const [tab, setTab] = useState<(typeof SECTIONS)[number]["key"]>("lists");

  if (!isAdmin) return <EmptyNote>Only Owner and Admin seats can customize APD Programs.</EmptyNote>;

  return (
    <div className="space-y-6">
      <ApdNav />
      <div data-tour="apd-customize">
      <PageTitle
        title="APD Customization"
        subtitle="Change how APD Programs works for everyone — dropdown choices, extra fields, log types, page layout, health scoring and the AI assistant. Changes apply right away; nothing here deletes project data."
      />
      </div>
      <ApdSetupNotice />
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {SECTIONS.map((x) => (
          <button
            key={x.key}
            onClick={() => setTab(x.key)}
            className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors", tab === x.key ? "bg-primary text-white shadow" : "bg-white text-[#1e2c40] ring-1 ring-border hover:bg-muted")}
          >
            <x.icon className="h-4 w-4" /> {x.label}
          </button>
        ))}
      </div>
      {tab === "lists" && <ListsPanel key={k(s.lists)} s={s} actor={actor} />}
      {tab === "fields" && <FieldsPanel key={k(s.fields)} s={s} actor={actor} />}
      {tab === "kinds" && <KindsPanel key={k(s.kinds)} s={s} actor={actor} />}
      {tab === "layout" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <TabsLayoutPanel key={k(s.tabs)} s={s} actor={actor} />
          <WidgetsLayoutPanel key={k(s.widgets)} s={s} actor={actor} />
        </div>
      )}
      {tab === "health" && <HealthPanel key={k(s.health)} s={s} actor={actor} />}
      {tab === "ai" && <AiPanel key={k(s.ai)} s={s} actor={actor} />}
      {tab === "rules" && <RulesPanel key={k(s.rules)} s={s} actor={actor} />}
    </div>
  );
}
