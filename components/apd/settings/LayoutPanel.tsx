"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SortableList } from "../SortableList";
import { SectionShell } from "./shared";
import type { ApdSettings, LayoutEntry } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

function LayoutEditor<K extends string>({ items, onChange }: { items: LayoutEntry<K>[]; onChange: (next: LayoutEntry<K>[]) => void }) {
  return (
    <SortableList
      items={items}
      getId={(x) => x.key}
      onReorder={onChange}
      render={(x, handle) => (
        <div className={cn("flex items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-border", x.hidden && "opacity-50")}>
          {handle}
          <Input className="h-8 w-auto flex-1" value={x.label} onChange={(e) => onChange(items.map((y) => (y.key === x.key ? { ...y, label: e.target.value } : y)))} aria-label="Label" />
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label={x.hidden ? "Show" : "Hide"}
            onClick={() => {
              const next = items.map((y) => (y.key === x.key ? { ...y, hidden: !y.hidden } : y));
              if (next.every((y) => y.hidden)) return;
              onChange(next);
            }}
          >
            {x.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
        </div>
      )}
    />
  );
}

export function TabsLayoutPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [tabs, setTabs] = useState(s.tabs);
  const [dirty, setDirty] = useState(false);
  return (
    <SectionShell
      section="tabs"
      title="Project page tabs"
      subtitle="Drag to change the order, rename, or hide tabs on every project page. The first visible tab opens by default."
      value={tabs.map((t) => ({ ...t, label: t.label.trim() || t.key }))}
      dirty={dirty}
      actor={actor}
      onSaved={() => setDirty(false)}
    >
      <LayoutEditor
        items={tabs}
        onChange={(n) => {
          setTabs(n);
          setDirty(true);
        }}
      />
    </SectionShell>
  );
}

export function WidgetsLayoutPanel({ s, actor }: { s: ApdSettings; actor: string | null }) {
  const [w, setW] = useState(s.widgets);
  const [dirty, setDirty] = useState(false);
  return (
    <SectionShell
      section="widgets"
      title="Dashboard sections"
      subtitle="Order and visibility of the APD Dashboard sections (also changeable with “Arrange” on the dashboard). Small sections sit side by side."
      value={w.map((t) => ({ ...t, label: t.label.trim() || t.key }))}
      dirty={dirty}
      actor={actor}
      onSaved={() => setDirty(false)}
    >
      <LayoutEditor
        items={w}
        onChange={(n) => {
          setW(n);
          setDirty(true);
        }}
      />
    </SectionShell>
  );
}
