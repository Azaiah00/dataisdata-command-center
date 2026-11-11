-- =====================================================================
-- November 2026 — Add "APD Project" to the Engagement Type list
-- Supabase Dashboard → SQL Editor → New query → paste this whole file → Run.
--
-- Adds one choice to Admin > Field Options > Engagement Type, right after "Project-Based".
-- An engagement with this type shows the APD Programs card (APD Projects, APD Dashboard,
-- APD Templates) on its page. Nothing else is changed. Safe to run more than once.
-- =====================================================================

INSERT INTO public.portal_field_options (field_key, value, description, sort_order, active)
SELECT 'engagement_type', 'APD Project',
       'A Medicaid Advance Planning Document (APD) project. The engagement page opens APD Projects, the APD Dashboard and APD Templates.',
       COALESCE((SELECT sort_order FROM public.portal_field_options WHERE field_key = 'engagement_type' AND value = 'Project-Based' LIMIT 1), 40) + 5,
       true
WHERE to_regclass('public.portal_field_options') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.portal_field_options
    WHERE field_key = 'engagement_type' AND lower(value) IN ('apd project', 'adp project')
  );

-- Read-only check: the Engagement Type list, in order.
SELECT value, sort_order, active FROM public.portal_field_options
WHERE field_key = 'engagement_type'
ORDER BY sort_order;
