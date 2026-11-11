"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, ClipboardList, DatabaseZap, LayoutDashboard, Layers, Settings2, Sparkles, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/auth/AccessProvider";
import { apdSchemaReady, MIGRATION_FILE } from "@/lib/apd/data";
import { choiceOf } from "@/lib/apd/settings";
import type { ApdSettings, ListKey, Tone } from "@/lib/apd/types";
import type { HealthLevel } from "@/lib/apd/health";

export const TONE_CLASS: Record<Tone, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  teal: "bg-teal-50 text-teal-800 ring-teal-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  violet: "bg-violet-50 text-violet-800 ring-violet-200",
};
export const TONE_DOT: Record<Tone, string> = {
  gray: "bg-slate-400",
  blue: "bg-sky-500",
  teal: "bg-teal-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  violet: "bg-violet-500",
};
export const TONES: Tone[] = ["gray", "blue", "teal", "green", "amber", "red", "violet"];

export function ToneBadge({ tone = "gray", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", TONE_CLASS[tone], className)}>{children}</span>;
}

export function ChoiceBadge({ s, list, value, className }: { s: ApdSettings; list: ListKey; value: string | null | undefined; className?: string }) {
  const c = choiceOf(s, list, value);
  if (!c) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <ToneBadge tone={c.tone || "gray"} className={className}>
      {c.value}
    </ToneBadge>
  );
}

export function HealthBadge({ level, score, className }: { level: HealthLevel; score?: number; className?: string }) {
  const tone: Tone = level === "On track" ? "green" : level === "At risk" ? "amber" : "red";
  return (
    <ToneBadge tone={tone} className={className}>
      <span className={cn("h-1.5 w-1.5 rounded-full", TONE_DOT[tone])} />
      {level}
      {score !== undefined && <span className="font-normal opacity-70">· {score}</span>}
    </ToneBadge>
  );
}

/** Name to stamp on records ("created by", "approved by"). */
export function useActor(): string | null {
  const { realUser } = useAccess();
  return realUser?.full_name || null;
}

const NAV = [
  { href: "/apd", label: "Projects", icon: ClipboardList, module: "apd_projects" as const, exact: true },
  { href: "/apd/dashboard", label: "Dashboard", icon: LayoutDashboard, module: "apd_dashboard" as const },
  { href: "/apd/templates", label: "Templates", icon: Layers, module: "apd_templates" as const },
  { href: "/apd/pricing", label: "Pricing & payments", icon: Wallet, module: "apd_pricing" as const },
];

/** Sub-navigation shared by every APD page. */
export function ApdNav() {
  const pathname = usePathname() || "";
  const { canSee, isAdmin } = useAccess();
  const items = NAV.filter((n) => canSee(n.module));
  const active = (href: string, exact?: boolean) => (exact ? pathname === href || /^\/apd\/(?!dashboard|templates|pricing)[^/]+/.test(pathname) : pathname.startsWith(href));
  return (
    <nav data-tour="apd-nav" className="flex flex-wrap items-center gap-1.5 print:hidden" aria-label="APD Programs">
      {items.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors",
            active(n.href, n.exact) ? "bg-[#1e2c40] text-white" : "bg-white text-[#1e2c40] ring-1 ring-border hover:bg-muted"
          )}
        >
          <n.icon className="h-4 w-4" /> {n.label}
        </Link>
      ))}
      {isAdmin && (
        <Link
          href="/admin/apd-settings"
          className={cn(
            "ml-auto inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ring-primary/30 transition-colors",
            pathname.startsWith("/admin/apd-settings") ? "bg-primary text-white" : "bg-secondary text-primary hover:bg-primary/10"
          )}
        >
          <Settings2 className="h-4 w-4" /> Customize
        </Link>
      )}
    </nav>
  );
}

/** Shows how to install the tables when the migration hasn't been run. */
export function ApdSetupNotice({ onReady }: { onReady?: (ready: boolean) => void }) {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    apdSchemaReady().then((r) => {
      setReady(r);
      onReady?.(r);
    });
  }, [onReady]);
  if (ready !== false) return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <DatabaseZap className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-semibold">APD Programs needs a one-time database update.</p>
        <p className="mt-1">
          Supabase Dashboard → SQL Editor → New query → paste <code className="rounded bg-white/70 px-1">{MIGRATION_FILE}</code> → Run. It only adds new tables; nothing existing is changed.
        </p>
      </div>
    </div>
  );
}

export function AiDraftNotice({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children || "AI draft — check it before you use it. Nothing is saved to the project until you choose what to keep."}</span>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn("flex h-40 items-center justify-center", className)}>
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
    </div>
  );
}

export function Card({ title, action, children, className, subtitle, tour }: { title?: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; tour?: string }) {
  return (
    <section data-tour={tour} className={cn("min-w-0 rounded-3xl bg-white p-5 shadow-md sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h2 className="text-base font-bold text-foreground">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export const inputClass =
  "h-10 w-full rounded-xl border border-input bg-white px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";
