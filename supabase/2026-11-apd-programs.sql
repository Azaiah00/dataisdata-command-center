-- =====================================================================
-- November 2026 — APD Programs (Medicaid APD project workspace)
-- Supabase Dashboard → SQL Editor → New query → paste this whole file → Run.
--
-- WHAT IT DOES
--   Creates the NEW tables behind the "APD Programs" section of the portal:
--     apd_settings        Owner/Admin customization (choice lists, custom fields, layout, AI, health rules)
--     apd_templates       Reusable project templates (phases, deliverables, checklists, starter evidence/risks)
--     apd_projects        One row per APD project (state, agency, APD type, phase, status, links to CRM)
--     apd_key_dates       Key dates entered in the portal (kickoff, CMS submission, approvals, ...)
--     apd_phases          Project phases (copied from the template, editable per project)
--     apd_deliverables    Deliverables with owner / reviewer / approver, status, checklist
--     apd_team            People on the project and their responsibilities (drives Workload)
--     apd_items           Logs: blockers, decisions, dependencies, risks, actions, approvals, issues
--     apd_meetings        Meeting notes (+ reviewed AI summary)
--     apd_evidence        Verified-vs-unknown evidence log
--     apd_reports         Weekly status reports (draft → approved)
--     apd_pricing_notes   Payment / pricing notes (sensitive section)
--     apd_ai_runs         Every AI draft and who reviewed it
--     apd_activity        Project activity history
--
-- WHAT IT DOES NOT DO
--   Does not change, update or delete any existing table or row. No UPDATE, DELETE, DROP or TRUNCATE
--   on anything that already exists. Safe to run more than once.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.apd_settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by  text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_templates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  description text,
  state       text,
  apd_type    text,
  structure   jsonb NOT NULL DEFAULT '{}'::jsonb,
  active      boolean NOT NULL DEFAULT true,
  created_by  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_projects (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id     uuid REFERENCES public.apd_templates(id) ON DELETE SET NULL,
  name            text NOT NULL,
  code            text,
  state           text,
  agency_name     text,
  client_type     text,
  account_id      uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  engagement_id   uuid REFERENCES public.engagements(id) ON DELETE SET NULL,
  apd_type        text,
  current_phase   text,
  federal_fiscal_year text,
  status          text,
  health_override text,
  health_note     text,
  owner_name      text,
  start_date      date,
  target_date     date,
  summary         text,
  client_portal_enabled boolean NOT NULL DEFAULT false,
  custom          jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_key_dates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  label       text NOT NULL,
  kind        text,
  date        date,
  status      text,
  notes       text,
  custom      jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_phases (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text,
  status      text,
  start_date  date,
  end_date    date,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_deliverables (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  phase_id      uuid REFERENCES public.apd_phases(id) ON DELETE SET NULL,
  name          text NOT NULL,
  description   text,
  owner_name    text,
  reviewer_name text,
  approver_name text,
  due_date      date,
  status        text,
  percent       integer,
  version       text,
  link_url      text,
  checklist     jsonb NOT NULL DEFAULT '[]'::jsonb,
  requires_approval boolean NOT NULL DEFAULT false,
  approved_by   text,
  approved_at   timestamptz,
  completed_at  timestamptz,
  client_visible boolean NOT NULL DEFAULT false,
  notes         text,
  custom        jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order    integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_team (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  person_name     text NOT NULL,
  organization    text,
  role            text,
  responsibility  text,
  email           text,
  capacity_hours  numeric,
  contractor_id   uuid,
  contact_id      uuid,
  custom          jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order      integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  kind            text NOT NULL,
  title           text NOT NULL,
  details         text,
  owner_name      text,
  due_date        date,
  status          text,
  priority        text,
  likelihood      text,
  impact          text,
  deliverable_id  uuid REFERENCES public.apd_deliverables(id) ON DELETE SET NULL,
  meeting_id      uuid,
  decided_by      text,
  decision_date   date,
  resolution      text,
  source          text NOT NULL DEFAULT 'manual',
  client_visible  boolean NOT NULL DEFAULT false,
  custom          jsonb NOT NULL DEFAULT '{}'::jsonb,
  closed_at       timestamptz,
  created_by      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_meetings (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  title           text NOT NULL,
  meeting_type    text,
  meeting_date    date,
  attendees       text,
  agenda          text,
  notes           text,
  summary         text,
  summary_status  text NOT NULL DEFAULT 'none',
  summary_reviewed_by text,
  custom          jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_evidence (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  claim           text NOT NULL,
  category        text,
  status          text NOT NULL DEFAULT 'Unknown',
  importance      text,
  source          text,
  source_url      text,
  owner_name      text,
  due_date        date,
  verified_by     text,
  verified_at     timestamptz,
  deliverable_id  uuid REFERENCES public.apd_deliverables(id) ON DELETE SET NULL,
  notes           text,
  origin          text NOT NULL DEFAULT 'manual',
  custom          jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_reports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  title           text NOT NULL,
  week_start      date,
  week_end        date,
  body            text,
  snapshot        jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          text NOT NULL DEFAULT 'Draft',
  ai_assisted     boolean NOT NULL DEFAULT false,
  approved_by     text,
  approved_at     timestamptz,
  client_visible  boolean NOT NULL DEFAULT false,
  created_by      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_pricing_notes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid NOT NULL REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  kind        text,
  title       text NOT NULL,
  amount      numeric,
  due_date    date,
  status      text,
  notes       text,
  custom      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_ai_runs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  feature       text NOT NULL,
  target_type   text,
  target_id     uuid,
  input_summary text,
  output        jsonb,
  model         text,
  status        text NOT NULL DEFAULT 'Needs review',
  reviewed_by   text,
  reviewed_at   timestamptz,
  created_by    text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apd_activity (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid REFERENCES public.apd_projects(id) ON DELETE CASCADE,
  message     text NOT NULL,
  actor_name  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS apd_key_dates_project_idx    ON public.apd_key_dates (project_id);
CREATE INDEX IF NOT EXISTS apd_phases_project_idx       ON public.apd_phases (project_id);
CREATE INDEX IF NOT EXISTS apd_deliverables_project_idx ON public.apd_deliverables (project_id);
CREATE INDEX IF NOT EXISTS apd_team_project_idx         ON public.apd_team (project_id);
CREATE INDEX IF NOT EXISTS apd_items_project_idx        ON public.apd_items (project_id, kind);
CREATE INDEX IF NOT EXISTS apd_meetings_project_idx     ON public.apd_meetings (project_id);
CREATE INDEX IF NOT EXISTS apd_evidence_project_idx     ON public.apd_evidence (project_id);
CREATE INDEX IF NOT EXISTS apd_reports_project_idx      ON public.apd_reports (project_id);
CREATE INDEX IF NOT EXISTS apd_pricing_project_idx      ON public.apd_pricing_notes (project_id);
CREATE INDEX IF NOT EXISTS apd_ai_runs_project_idx      ON public.apd_ai_runs (project_id);
CREATE INDEX IF NOT EXISTS apd_activity_project_idx     ON public.apd_activity (project_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- Access
--   Demo sign-in phase: same open anon policy the other portal tables use.
--   Google sign-in phase (2026-10-phase2-google-auth-rls.sql already run): per-seat rules using
--   the APD modules (apd_projects, apd_dashboard, apd_templates, apd_pricing). Settings writes are
--   limited to Owner/Admin seats; pricing notes need the APD Pricing section.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  demo boolean := EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'accounts' AND policyname = 'Allow anon all on accounts');
  -- Per-seat rules only when ALL the phase-2 helper functions exist (2026-10-phase2-google-auth-rls.sql fully run).
  phase2 boolean := to_regprocedure('public.portal_can_view_any(text[])') IS NOT NULL
                AND to_regprocedure('public.portal_can_write_any(text[])') IS NOT NULL
                AND to_regprocedure('public.portal_can(text,text)') IS NOT NULL
                AND to_regprocedure('public.portal_is_admin()') IS NOT NULL;
  view_mods text := $m$ARRAY['apd_projects','apd_dashboard','apd_templates','apd_pricing']$m$;
  write_mods text := $m$ARRAY['apd_projects']$m$;
BEGIN
  FOREACH t IN ARRAY ARRAY['apd_settings','apd_templates','apd_projects','apd_key_dates','apd_phases','apd_deliverables',
                           'apd_team','apd_items','apd_meetings','apd_evidence','apd_reports','apd_pricing_notes',
                           'apd_ai_runs','apd_activity']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon, authenticated', t);

    IF demo AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'Allow anon all on ' || t) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO anon USING (true) WITH CHECK (true)', 'Allow anon all on ' || t, t);
    END IF;

    IF phase2 AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'apd_select') THEN
      IF t = 'apd_pricing_notes' THEN
        EXECUTE format($p$CREATE POLICY apd_select ON public.%I FOR SELECT TO authenticated USING (public.portal_can('apd_pricing','view'))$p$, t);
        EXECUTE format($p$CREATE POLICY apd_write ON public.%I FOR ALL TO authenticated USING (public.portal_can_write_any(ARRAY['apd_pricing'])) WITH CHECK (public.portal_can_write_any(ARRAY['apd_pricing']))$p$, t);
      ELSIF t = 'apd_settings' THEN
        EXECUTE format($p$CREATE POLICY apd_select ON public.%I FOR SELECT TO authenticated USING (public.portal_can_view_any(%s))$p$, t, view_mods);
        EXECUTE format($p$CREATE POLICY apd_write ON public.%I FOR ALL TO authenticated USING (public.portal_is_admin()) WITH CHECK (public.portal_is_admin())$p$, t);
      ELSIF t = 'apd_templates' THEN
        EXECUTE format($p$CREATE POLICY apd_select ON public.%I FOR SELECT TO authenticated USING (public.portal_can_view_any(%s))$p$, t, view_mods);
        EXECUTE format($p$CREATE POLICY apd_write ON public.%I FOR ALL TO authenticated USING (public.portal_can_write_any(ARRAY['apd_templates'])) WITH CHECK (public.portal_can_write_any(ARRAY['apd_templates']))$p$, t);
      ELSE
        EXECUTE format($p$CREATE POLICY apd_select ON public.%I FOR SELECT TO authenticated USING (public.portal_can_view_any(%s))$p$, t, view_mods);
        EXECUTE format($p$CREATE POLICY apd_write ON public.%I FOR ALL TO authenticated USING (public.portal_can_write_any(%s)) WITH CHECK (public.portal_can_write_any(%s))$p$, t, write_mods, write_mods);
      END IF;
    END IF;
  END LOOP;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Read-only check: every APD table exists (all should say true).
SELECT t AS apd_table, to_regclass('public.' || t) IS NOT NULL AS installed
FROM unnest(ARRAY['apd_settings','apd_templates','apd_projects','apd_key_dates','apd_phases','apd_deliverables',
                  'apd_team','apd_items','apd_meetings','apd_evidence','apd_reports','apd_pricing_notes',
                  'apd_ai_runs','apd_activity']) AS t;
