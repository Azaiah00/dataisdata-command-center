# November 2026 — APD Programs

A new **APD Programs** section in the Command Center for running Medicaid Advance Planning Document
(APD) projects for Virginia or any other state. It's built to be reused and to be customized by
Owner/Admin seats without code changes.

## 1. Run once (database)

Supabase Dashboard → **SQL Editor** → New query → paste **`2026-11-apd-programs.sql`** → **Run**.

- Only creates new `apd_*` tables. Nothing existing is updated, deleted or renamed.
- Safe to run more than once. The last result grid should show `true` for all 14 tables.
- Works in both sign-in phases: demo (open anon policy, like the other tables) and Google sign-in
  (per-seat rules using the new APD modules; settings writes are Owner/Admin only).

Until it runs, the APD pages show a yellow "needs a one-time database update" notice.

## 2. Turn on AI (optional)

Netlify → Site configuration → Environment variables:

| Variable | Value |
|---|---|
| `ANTHROPIC_API_KEY` | Your Anthropic API key (server only — never `NEXT_PUBLIC_`) |
| `ANTHROPIC_MODEL` | Optional. Defaults to `claude-sonnet-4-5`; Admins can also set it in APD Customization → AI |

Redeploy. APD Customization → AI shows "Connected" when the key is present. For local dev, put the same
lines in `.env.local`.

How AI is kept safe:
- The key only lives on the server (`app/api/apd-ai/route.ts`). In Google sign-in mode the endpoint
  requires a signed-in portal user.
- Every AI answer is a **draft**. The person ticks what to keep before anything is saved; every draft is
  logged in `apd_ai_runs` with who reviewed it (project → *AI history* tab).
- The model is told never to invent facts, dates, citations or dollar amounts. Health scores and report
  numbers are computed by code.
- "Check against APD process" always runs a plain keyword scan first (no AI) against the editable checklist.

## 3. Who sees what

New sections in Users & Permissions under **APD Programs**:

| Section | Path | Notes |
|---|---|---|
| APD Projects | `/apd` | Workspace for each project (CRUD) |
| APD Dashboard | `/apd/dashboard` | Weekly view, milestones, workload, health |
| APD Templates | `/apd/templates` | Reusable templates |

Owner/Admin seats see everything plus **Admin → APD Customization** (`/admin/apd-settings`).
The "Partner" permission presets leave APD Programs off.

**Where to find it:** APD Programs is not in the sidebar. Create an engagement with Engagement Type
**APD Project** (run `2026-11-apd-engagement-type.sql` once to add that choice, or add it in Admin → Field
Options). The engagement page then shows an **APD Programs** card with New APD project, APD Projects,
APD Dashboard and APD Templates.

## 4. What Owners and Admins can change (Admin → APD Customization)

- **Dropdown lists** — rename, recolor, reorder (drag), hide or add choices for statuses, APD types,
  priorities, evidence statuses, roles, meeting types, and key-date types. Renames can be carried
  over to existing records automatically.
- **Custom fields** — add fields (text, long text, number, money, date, dropdown, yes/no, link, person) to
  projects, deliverables, logs, meetings, evidence, team or key dates. They appear in the
  forms immediately; tick "Show in lists" to add a column.
- **Log types** — rename Blockers / Decisions / Risks / …, choose which fields each asks for, hide unused
  ones, or add new ones (e.g. "CMS questions").
- **Layout** — drag to reorder, rename or hide the tabs on every project page and the dashboard sections
  (the dashboard also has an "Arrange" button).
- **Health rules** — points per problem and the On track / At risk thresholds.
- **AI** — on/off per feature, house-style instructions, model.
- **APD checklist** — the checks used by "Check against APD process" (starter list must be confirmed
  against current CMS guidance).

Templates (`/apd/templates`) are edited with drag-and-drop for phases and deliverables; any project can be
saved back as a template from its page.

## 5. Ready for a client login later

Projects link to a CRM account, so a future client seat can be scoped to its account. Deliverables, log
items and weekly reports already have a "Share with client" flag, and projects have a "Client login access"
switch — they only store the choice today; nothing is shown to clients yet.
