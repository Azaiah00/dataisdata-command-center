"use client";

/**
 * "What's new" walkthrough — November 2026 APD Programs release.
 *
 * Shows a one-time welcome card to seats that can open APD Projects, then walks through every new
 * part of APD Programs on the real pages, switching project tabs and outlining each part as it goes.
 * It only reads and navigates: it never saves, creates or changes a record. The "What's new" pill
 * stays in the corner (bottom-left) so the walkthrough can be replayed for a demo.
 *
 * TEMPORARY: remove this file and its two references (DashboardLayout.tsx and ModuleTour.tsx)
 * when the update no longer needs introducing. It also switches itself off at WHATS_NEW_UNTIL.
 */

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, FileStack, Minus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOptionalAccess } from "@/components/auth/AccessProvider";
import type { ModuleKey } from "@/lib/access/modules";
import { isPublicPath } from "@/lib/access/modules";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useIsNew } from "@/lib/engagementClassification";

/** The walkthrough (and its pill) disappear by themselves after this moment. */
export const WHATS_NEW_UNTIL = "2027-01-01T05:00:00Z"; // Thu Dec 31, 2026, midnight Eastern

/* ---------------- state (per browser, survives page changes) ---------------- */

type State = { seen: boolean; open: boolean; step: number };
const KEY = "did-whatsnew-2026-11-apd-programs";
const EVENT = "did-whatsnew";
const DEFAULT: State = { seen: false, open: false, step: 0 };
let memory: State | null = null;
let snap: State | null = null;
let snapRaw: string | null = "__unset__";

function read(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return memory || DEFAULT;
    return { ...DEFAULT, ...(JSON.parse(raw) as Partial<State>) };
  } catch {
    return memory || DEFAULT;
  }
}
function write(s: State) {
  memory = s;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: still works for this visit */
  }
  snap = null;
  window.dispatchEvent(new Event(EVENT));
}
function getSnapshot(): State {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (raw !== snapRaw || !snap) {
    snapRaw = raw;
    snap = read();
  }
  return snap;
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function useWhatsNewState() {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const update = useCallback((patch: Partial<State>) => write({ ...read(), ...patch }), []);
  return { state, ready, update };
}

/** True while this walkthrough's welcome card or steps are on screen (other tours stay out of the way). */
export function useWhatsNewBusy(): boolean {
  const { state, ready } = useWhatsNewState();
  const live = useIsNew(WHATS_NEW_UNTIL);
  const access = useOptionalAccess();
  const eligible = !!access && access.status === "ready" && access.can("apd_projects") && !access.isPreviewing;
  return ready && live && eligible && (!state.seen || state.open);
}

/* ---------------- steps ---------------- */

type Ctx = { projectId: string | null };
type Step = {
  title: string;
  body: string;
  todo?: string;
  path: (c: Ctx) => string | null;
  /** data-tour value of the element to outline on that page. */
  target?: string;
  /** Project page tab to open first (by its data-tour="apd-tab-…" button). */
  tab?: string;
  module?: ModuleKey;
  action?: "view" | "create" | "edit";
  /** Only Owner and Admin seats see this step. */
  adminOnly?: boolean;
};

const project = (c: Ctx) => (c.projectId ? `/apd/${c.projectId}` : null);

const STEPS: Step[] = [
  {
    title: "A new section: APD Programs",
    body: "Everything for Medicaid APD projects now lives in one place in the sidebar: Projects, a weekly Dashboard, reusable Templates and Pricing & payments. It works for Virginia today and for any other state later.",
    path: () => "/apd",
    target: "apd-nav",
    module: "apd_projects",
  },
  {
    title: "Reusable templates",
    body: "A template holds the phases, deliverables, checklists, roles, key dates, starter evidence questions and risks for a kind of APD project. Add the starter Medicaid APD template, then drag phases and deliverables to match how we work.",
    todo: "Open a template to see the drag-and-drop builder.",
    path: () => "/apd/templates",
    target: "apd-templates",
    module: "apd_templates",
  },
  {
    title: "Start a project from a template",
    body: "Pick a template, fill in what you know (state, agency, APD type, start date) and enter the key dates. Phases and deliverable due dates are worked out from the start date. Anything unknown can be left blank and added later.",
    path: () => "/apd/new",
    target: "apd-new-template",
    module: "apd_projects",
    action: "create",
  },
  {
    title: "Project health and key dates",
    body: "Every project gets a 0–100 health score from overdue work, open blockers, high risks, unverified facts and missed dates, with the reasons listed. Key dates (kickoff, CMS submission, approvals…) are entered and updated right here.",
    path: project,
    tab: "overview",
    target: "apd-health",
    module: "apd_projects",
  },
  {
    title: "AI assistant — drafts only",
    body: "Draft a project plan or find missing information with one click. The AI only suggests: you tick what to keep before anything is saved, and every draft is logged with who reviewed it. It never writes dollar amounts or match rates.",
    path: project,
    tab: "overview",
    target: "apd-ai",
    module: "apd_projects",
  },
  {
    title: "Phases & deliverables",
    body: "Each deliverable has an owner, reviewer and approver, a due date, a checklist and an approval record. Switch to Board to drag cards between status columns. Open a deliverable to run “Check against APD process”.",
    todo: "Try the Board view.",
    path: project,
    tab: "plan",
    target: "apd-tab-plan",
    module: "apd_projects",
  },
  {
    title: "Logs: blockers, decisions, risks and more",
    body: "Blockers, decisions, risks, dependencies, approvals, next actions and issues — each with owner, due date and status. Items can also come from meeting summaries.",
    path: project,
    tab: "logs",
    target: "apd-tab-logs",
    module: "apd_projects",
  },
  {
    title: "Evidence log: verified vs unknown",
    body: "Every fact the APD relies on is tracked as Verified, Unknown, Assumed or Disputed. Nothing can be marked verified without naming its source. The starter questions come from the template.",
    path: project,
    tab: "evidence",
    target: "apd-tab-evidence",
    module: "apd_projects",
  },
  {
    title: "Meetings with AI summaries",
    body: "Keep meeting notes on the project. “Summarize with AI” pulls out decisions, action items, risks and open questions — you pick which ones go into the logs.",
    path: project,
    tab: "meetings",
    target: "apd-tab-meetings",
    module: "apd_projects",
  },
  {
    title: "Team & responsibilities",
    body: "Add DataIsData staff and state contacts with their roles. The “Who owns what” table shows each person's open deliverables, reviews, approvals and overdue items.",
    path: project,
    tab: "team",
    target: "apd-tab-team",
    module: "apd_projects",
  },
  {
    title: "Weekly status reports",
    body: "Draft this week's report in one click: completed work, what's coming up, overdue items, blockers, risks, decisions and key dates are pulled from the project. Edit it, optionally let AI write the summary, approve it and download a branded PDF.",
    path: project,
    tab: "reports",
    target: "apd-tab-reports",
    module: "apd_projects",
  },
  {
    title: "Save a project as a template",
    body: "When a project goes well, save it as a template so the next APD project — in Virginia or another state — starts from what worked.",
    path: project,
    target: "apd-save-template",
    module: "apd_templates",
    action: "create",
  },
  {
    title: "The APD Dashboard",
    body: "The weekly view across every APD project: headline numbers, health, done / due / overdue, milestones, workload by person, blockers, verified vs unknown and recent decisions. Filter to one project with the dropdown.",
    todo: "Admins can press Arrange to reorder or hide sections.",
    path: () => "/apd/dashboard",
    target: "apd-dash",
    module: "apd_dashboard",
  },
  {
    title: "Pricing & payments",
    body: "Rates, payment terms, milestone payments and invoices for APD projects, with totals by status. This section is marked sensitive: only seats you allow can see it, and it is never sent to AI.",
    path: () => "/apd/pricing",
    target: "apd-pricing",
    module: "apd_pricing",
  },
  {
    title: "Customize it yourself",
    body: "Admin > APD Customization lets Owner and Admin seats change dropdown choices, add custom fields to any form, rename or add log types, reorder and hide tabs and dashboard sections, tune the health score, control the AI and edit the APD checklist — no developer needed.",
    path: () => "/admin/apd-settings",
    target: "apd-customize",
    adminOnly: true,
  },
];

/* ---------------- component ---------------- */

export function WhatsNewTour() {
  const pathname = usePathname();
  const router = useRouter();
  const access = useOptionalAccess();
  const { state, ready, update } = useWhatsNewState();
  const live = useIsNew(WHATS_NEW_UNTIL);
  const [collapsed, setCollapsed] = useState(false);
  const [ctx, setCtx] = useState<Ctx>({ projectId: null });

  const eligible = !!access && access.status === "ready" && access.can("apd_projects") && !access.isPreviewing && !isPublicPath(pathname);

  // Only the steps this seat can actually open.
  const steps = useMemo(
    () => (access ? STEPS.filter((s) => (!s.module || access.can(s.module, s.action || "view")) && (!s.adminOnly || access.isAdmin)) : []),
    [access]
  );
  const idx = Math.max(0, Math.min(steps.length - 1, state.step));
  const step = steps[idx];
  const target = step ? step.path(ctx) : null;
  const here = !!target && pathname === target;

  // The most recent APD project, to show the project steps on. Read only.
  useEffect(() => {
    if (!eligible || !live || (state.seen && !state.open) || ctx.projectId) return;
    let alive = true;
    supabase
      .from("apd_projects")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        const row = (error ? [] : data || [])[0] as { id: string } | undefined;
        if (alive && row) setCtx({ projectId: row.id });
      });
    return () => {
      alive = false;
    };
  }, [eligible, live, state.seen, state.open, state.step, ctx.projectId]);

  // Open the step's project tab (if any), then outline the step's element once it appears.
  useEffect(() => {
    if (!state.open || !step || !here || (!step.target && !step.tab)) return;
    let el: HTMLElement | null = null;
    let tabClicked = !step.tab;
    let tries = 0;
    const t = window.setInterval(() => {
      if (!tabClicked) {
        const tabEl = document.querySelector<HTMLElement>(`[data-tour="apd-tab-${step.tab}"]`);
        if (tabEl) {
          tabEl.click();
          tabClicked = true;
        } else if (++tries > 40) {
          window.clearInterval(t);
        }
        return;
      }
      if (!step.target) return window.clearInterval(t);
      el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (el || ++tries > 60) {
        window.clearInterval(t);
        if (!el) return;
        el.classList.add("tour-spotlight");
        // On phones the step card fills the bottom of the screen, so bring the item to the top instead.
        if (window.innerWidth < 640) {
          window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 84), behavior: "smooth" });
        } else {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    }, 150);
    return () => {
      window.clearInterval(t);
      el?.classList.remove("tour-spotlight");
    };
  }, [state.open, step, here]);

  if (!ready || !live || !eligible || !steps.length) return null;

  const goTo = (i: number) => {
    const n = Math.max(0, Math.min(steps.length - 1, i));
    update({ step: n, open: true, seen: true });
    const p = steps[n].path(ctx);
    if (p && pathname !== p) router.push(p);
  };

  if (state.open && step) {
    const last = idx === steps.length - 1;
    return (
      <aside
        aria-label="What's new walkthrough"
        className="fixed z-[70] bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[390px] rounded-3xl bg-white shadow-2xl ring-1 ring-border overflow-hidden print:hidden"
      >
        <div className="flex items-center gap-2 bg-brand-green-dark px-4 py-2 text-white">
          <Sparkles className="w-4 h-4 shrink-0" />
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] truncate">
            What&apos;s new · {idx + 1} of {steps.length}
          </p>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="ml-auto inline-flex h-10 w-10 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white sm:hidden"
            aria-label={collapsed ? "Show step details" : "Hide step details"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => update({ open: false })}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white sm:ml-auto"
            aria-label="Minimize walkthrough"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
        <div className="h-1 bg-border">
          <div className="h-full bg-brand-green-bright transition-all" style={{ width: `${((idx + 1) / steps.length) * 100}%` }} />
        </div>
        <div className={cn("px-4 pt-3 pb-3 sm:pt-4 max-h-[30vh] sm:max-h-[42vh] overflow-y-auto", collapsed && "hidden sm:block")} aria-live="polite">
          <div className="flex items-start gap-2">
            <h2 className="text-base font-bold text-foreground leading-snug">{step.title}</h2>
            <span className="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold bg-secondary text-primary">New</span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
          {step.todo && (
            <p className="mt-3 flex gap-2 rounded-2xl bg-muted px-3 py-2.5 text-sm text-brand-green-dark">
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-brand-green-bright" />
              <span>{step.todo}</span>
            </p>
          )}
          {!target && (
            <p className="mt-3 rounded-2xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              Create an APD project first (step 3) to see this on a real project.
            </p>
          )}
          {!here && target && (
            <Button variant="outline" size="sm" className="mt-3 h-10" onClick={() => router.push(target)}>
              Take me there <ArrowRight className="w-4 h-4" />
            </Button>
          )}
        </div>
        {collapsed && <p className="px-4 pt-3 text-sm font-semibold text-foreground truncate sm:hidden">{step.title}</p>}
        <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
          <Button variant="ghost" size="sm" className="h-10" onClick={() => goTo(idx - 1)} disabled={idx === 0}>
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
          {last ? (
            <Button size="sm" className="h-10" onClick={() => update({ open: false, step: 0 })}>
              Finish
            </Button>
          ) : (
            <Button size="sm" className="h-10" onClick={() => goTo(idx + 1)}>
              Next <ArrowRight className="w-4 h-4" />
            </Button>
          )}
        </div>
      </aside>
    );
  }

  if (!state.seen) {
    return (
      <aside
        aria-label="What's new"
        className="fixed z-[70] bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[410px] rounded-3xl bg-white shadow-2xl ring-1 ring-border overflow-hidden print:hidden"
      >
        <div className="relative bg-gradient-to-br from-brand-green-dark via-primary to-brand-green-muted p-5 text-white">
          <button
            type="button"
            onClick={() => update({ seen: true })}
            className="absolute right-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/80">
            <Sparkles className="w-4 h-4" /> Explore what&apos;s new
          </p>
          <h2 className="mt-2 text-xl font-bold leading-tight pr-8 flex items-center gap-2">
            <FileStack className="w-5 h-5 shrink-0" /> APD Programs
          </h2>
          <p className="mt-1 text-sm text-white/80">A complete workspace for running Medicaid APD projects — reusable for Virginia and any other state.</p>
        </div>
        <ul className="space-y-2 p-5 text-sm text-foreground max-h-[34vh] sm:max-h-none overflow-y-auto">
          {[
            "Reusable templates: phases, deliverables, checklists and roles",
            "Project workspace: owners, status, blockers, decisions, risks, dependencies, approvals and next actions",
            "Evidence log that separates verified facts from unknowns",
            "Weekly reports, milestones, workload, health and pricing dashboards",
            "AI drafts for plans, deliverable checks, meeting summaries and status reports — always reviewed by a person",
            "Owners and Admins can customize fields, lists, tabs and layout themselves",
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-green-bright" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <p className="px-5 -mt-2 pb-3 text-xs text-muted-foreground">Nothing in the rest of the portal has changed. The walkthrough only looks around — it never saves anything.</p>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="ghost" className="h-10" onClick={() => update({ seen: true })}>
            Not now
          </Button>
          <Button className="h-10" onClick={() => goTo(0)}>
            Take the tour <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </aside>
    );
  }

  // After the welcome card: a small pill to reopen the walkthrough while the update is new.
  return (
    <Button
      onClick={() => update({ open: true })}
      className="fixed z-[55] bottom-4 left-4 lg:left-[17rem] h-11 rounded-full shadow-xl print:hidden"
      aria-label="Open the What's new walkthrough"
    >
      <Sparkles className="w-4 h-4" /> What&apos;s new
    </Button>
  );
}
