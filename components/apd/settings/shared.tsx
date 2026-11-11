"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, TONES, TONE_DOT } from "../ui";
import { resetApdSection, saveApdSection } from "@/lib/apd/settings";
import type { ApdSettings, SettingsSection, Tone } from "@/lib/apd/types";
import { cn } from "@/lib/utils";

/** Card with Save / Reset for one customization section. */
export function SectionShell<S extends SettingsSection>({
  section,
  title,
  subtitle,
  value,
  dirty,
  actor,
  onSaved,
  beforeSave,
  children,
  extraActions,
}: {
  section: S;
  title: string;
  subtitle?: React.ReactNode;
  value: ApdSettings[S];
  dirty: boolean;
  actor: string | null;
  onSaved: () => void;
  beforeSave?: () => Promise<void> | void;
  children: React.ReactNode;
  extraActions?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await beforeSave?.();
      await saveApdSection(section, value, actor);
      toast.success("Saved. Everyone sees the change right away.");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    if (!window.confirm(`Put “${title}” back to the built-in defaults? Existing records are not changed.`)) return;
    setBusy(true);
    try {
      await resetApdSection(section, actor);
      toast.success("Back to defaults.");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reset.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card
      title={title}
      subtitle={subtitle}
      action={
        <>
          {extraActions}
          <Button variant="ghost" size="sm" onClick={reset} disabled={busy}>
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
          <Button size="sm" onClick={save} disabled={busy || !dirty}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
          </Button>
        </>
      }
    >
      {dirty && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Unsaved changes</p>}
      {children}
    </Card>
  );
}

export function TonePicker({ value, onChange }: { value?: Tone; onChange: (t: Tone) => void }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Color">
      {TONES.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={value === t}
          aria-label={t}
          title={t}
          onClick={() => onChange(t)}
          className={cn("h-5 w-5 rounded-full ring-offset-1 transition", TONE_DOT[t], value === t ? "ring-2 ring-[#1e2c40]" : "opacity-60 hover:opacity-100")}
        />
      ))}
    </div>
  );
}

export const uid = () => Math.random().toString(36).slice(2, 10);
