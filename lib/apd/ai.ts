"use client";

/** Client side of the APD AI assists. Every result is stored in apd_ai_runs as "Needs review". */
import { supabaseRaw } from "@/lib/supabase";
import { insertRow, updateRow } from "./data";
import type { AiFeature, ApdAiRun, ApdRule, ApdSettings } from "./types";

export interface AiResult<T> {
  output: T;
  runId: string | null;
  model: string;
}

export async function aiConfigured(): Promise<boolean> {
  try {
    const res = await fetch("/api/apd-ai", { cache: "no-store" });
    if (!res.ok) return false;
    return !!(await res.json()).configured;
  } catch {
    return false;
  }
}

export async function callApdAi<T>(
  feature: AiFeature,
  input: unknown,
  settings: ApdSettings,
  ctx: { projectId: string | null; targetType?: string; targetId?: string | null; summary: string; actor: string | null }
): Promise<AiResult<T>> {
  if (!settings.ai.enabled || !settings.ai.features[feature]) throw new Error("This AI feature is turned off in APD Customization.");
  const headers: Record<string, string> = { "content-type": "application/json", "x-apd-portal": "1" };
  try {
    const { data } = await supabaseRaw.auth.getSession();
    if (data.session?.access_token) headers.authorization = `Bearer ${data.session.access_token}`;
  } catch {
    /* demo sign-in has no session */
  }
  const res = await fetch("/api/apd-ai", {
    method: "POST",
    headers,
    body: JSON.stringify({ feature, input, instructions: settings.ai.instructions, model: settings.ai.model }),
  });
  let body: { output?: T; model?: string; error?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* handled below */
  }
  if (!res.ok || body.output === undefined) {
    if (res.status === 404) throw new Error("The AI endpoint isn't deployed yet. Redeploy the portal.");
    throw new Error(body.error || "The AI request failed. Please try again.");
  }
  let runId: string | null = null;
  try {
    const run = await insertRow<ApdAiRun>("ai", {
      project_id: ctx.projectId,
      feature,
      target_type: ctx.targetType || null,
      target_id: ctx.targetId || null,
      input_summary: ctx.summary.slice(0, 500),
      output: body.output as unknown as Record<string, unknown>,
      model: body.model || settings.ai.model,
      status: "Needs review",
      created_by: ctx.actor,
    });
    runId = run.id;
  } catch {
    /* logging is best effort */
  }
  return { output: body.output, runId, model: body.model || settings.ai.model };
}

export async function reviewAiRun(runId: string | null, status: ApdAiRun["status"], reviewer: string | null) {
  if (!runId) return;
  try {
    await updateRow("ai", runId, { status, reviewed_by: reviewer, reviewed_at: new Date().toISOString() });
  } catch {
    /* best effort */
  }
}

/* ------------------------------ deterministic APD checklist ------------------------------ */

export interface RuleCheck {
  rule: ApdRule;
  keywordFound: boolean;
  matched: string[];
}

export function rulesFor(s: ApdSettings, apdType: string | null): ApdRule[] {
  return s.rules.filter((r) => !r.hidden && (!r.apdTypes.length || !apdType || r.apdTypes.includes(apdType)));
}

/** Plain keyword scan — a hint only. "Found" means a keyword appears, not that the topic is covered well. */
export function keywordCheck(s: ApdSettings, apdType: string | null, text: string): RuleCheck[] {
  const t = text.toLowerCase();
  return rulesFor(s, apdType).map((rule) => {
    const matched = rule.keywords.filter((k) => k.trim() && t.includes(k.toLowerCase()));
    return { rule, keywordFound: matched.length > 0, matched };
  });
}

export const AI_RUN_LABELS: Record<AiFeature, string> = {
  draft_plan: "Project plan draft",
  check_deliverable: "Deliverable check",
  find_missing: "Missing information",
  summarize_meeting: "Meeting summary",
  status_report: "Status report narrative",
};

