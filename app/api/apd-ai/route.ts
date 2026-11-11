/**
 * APD Programs — AI assist endpoint (server only).
 *
 * The Anthropic API key lives only in the server environment (Netlify → Site configuration →
 * Environment variables → ANTHROPIC_API_KEY). It is never sent to the browser.
 *
 * Every answer is a DRAFT: the portal saves it as "Needs review" and nothing is applied to a project
 * until a person accepts it. The model is told never to produce dollar amounts or match-rate math —
 * those come from deterministic code / the budget workbook.
 */
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const FEATURES = ["draft_plan", "check_deliverable", "find_missing", "summarize_meeting", "status_report"] as const;
type Feature = (typeof FEATURES)[number];

const MAX_INPUT_CHARS = 60_000;

const BASE_RULES = `You assist a DataIsData project team that prepares Medicaid Advance Planning Documents (APDs) for a state Medicaid agency.
Everything you write is a DRAFT that a person will review before it is used.
Rules:
- Never invent facts, names, dates, regulation citations, approvals or dollar amounts. If something is not in the input, list it as an open question instead.
- Never calculate or state dollar figures, federal match rates or cost percentages. Say "to be calculated in the budget workbook" when a number is needed.
- Do not include patient information (PHI) even if it appears in the input.
- Be brief and specific. Use plain language.
- Reply with ONE JSON object only, matching the schema exactly. No markdown, no commentary.`;

const SCHEMAS: Record<Feature, { task: string; schema: string; maxTokens: number }> = {
  draft_plan: {
    task: "Suggest a practical project plan for this APD project: phases with deliverables (each with a short checklist), main risks, and open questions the team must answer. Build on what already exists rather than repeating it.",
    schema: `{"summary": string, "phases": [{"name": string, "description": string, "deliverables": [{"name": string, "description": string, "owner_role": string, "checklist": [string]}]}], "risks": [{"title": string, "details": string}], "open_questions": [string]}`,
    maxTokens: 4000,
  },
  check_deliverable: {
    task: "Review the deliverable text against each APD checklist rule. For every rule give a status: covered, partial, missing or not_applicable, with a one-sentence note quoting or pointing to the relevant part. 'keyword_found' only tells you a keyword appeared — judge the substance yourself. Then list missing information and concrete suggested edits.",
    schema: `{"summary": string, "findings": [{"rule_id": string, "status": "covered" | "partial" | "missing" | "not_applicable", "note": string}], "missing_info": [string], "suggested_edits": [string]}`,
    maxTokens: 3500,
  },
  find_missing: {
    task: "Look at this project snapshot and identify information that is missing, unconfirmed or inconsistent and would block an accurate APD or a good project plan. Phrase each as a fact to confirm. Do not repeat facts already listed as known unless they look wrong.",
    schema: `{"summary": string, "questions": [{"claim": string, "category": string, "importance": "Critical" | "High" | "Medium" | "Low", "why": string}]}`,
    maxTokens: 2500,
  },
  summarize_meeting: {
    task: "Summarize these meeting notes. Pull out decisions, action items (owner and due date only if stated — use null otherwise), risks and open questions. Use team member names exactly as given when they match.",
    schema: `{"summary": string, "decisions": [{"title": string, "decided_by": string | null}], "actions": [{"title": string, "owner": string | null, "due_date": "YYYY-MM-DD" | null}], "risks": [{"title": string, "details": string}], "open_questions": [string]}`,
    maxTokens: 2500,
  },
  status_report: {
    task: "Write the narrative for a weekly status report from the snapshot. The numbers in the snapshot were calculated by the system — repeat them exactly, do not compute new ones. 'summary' is 2–4 sentences for an executive reader. 'highlights' are the most important points. 'asks' are things the team needs from the state or others.",
    schema: `{"summary": string, "highlights": [string], "asks": [string]}`,
    maxTokens: 1500,
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

/** In Google sign-in mode, only signed-in portal users may call the endpoint. */
async function authorized(req: Request): Promise<boolean> {
  if (process.env.NEXT_PUBLIC_AUTH_MODE !== "google") return req.headers.get("x-apd-portal") === "1";
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !anon) return false;
  const sb = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  return !error && !!data.user;
}

function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("The AI answer was not in the expected format. Please try again.");
  return JSON.parse(t.slice(start, end + 1));
}

export async function GET() {
  return json({ configured: !!process.env.ANTHROPIC_API_KEY });
}

export async function POST(req: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json({ error: "AI isn't set up yet. Add ANTHROPIC_API_KEY to the site's environment variables (Netlify) and redeploy." }, 503);
  if (!(await authorized(req))) return json({ error: "Please sign in to the portal to use AI features." }, 401);

  let body: { feature?: string; input?: unknown; instructions?: string; model?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request." }, 400);
  }
  const feature = FEATURES.find((f) => f === body.feature);
  if (!feature) return json({ error: "Unknown AI feature." }, 400);
  const input = JSON.stringify(body.input ?? {});
  if (input.length > MAX_INPUT_CHARS) return json({ error: "That's too much text for one AI request. Shorten the notes or deliverable text and try again." }, 413);

  const model = typeof body.model === "string" && /^claude-[a-z0-9.-]{3,60}$/i.test(body.model) ? body.model : process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
  const extra = typeof body.instructions === "string" ? body.instructions.slice(0, 2000) : "";
  const spec = SCHEMAS[feature];
  const system = `${BASE_RULES}${extra ? `\n\nTeam instructions (follow unless they conflict with the rules above):\n${extra}` : ""}\n\nTask: ${spec.task}\n\nJSON schema:\n${spec.schema}`;

  try {
    const res = await fetch(`${(process.env.APD_AI_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "")}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: spec.maxTokens, system, messages: [{ role: "user", content: `Input (JSON):\n${input}` }] }),
    });
    const data = (await res.json()) as { content?: { type: string; text?: string }[]; error?: { message?: string }; model?: string };
    if (!res.ok) return json({ error: `AI service error: ${data.error?.message || res.statusText}` }, 502);
    const text = (data.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("");
    return json({ output: extractJson(text), model: data.model || model });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "The AI request failed." }, 502);
  }
}
