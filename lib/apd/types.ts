/**
 * APD Programs — shared types.
 * Tables are created by supabase/2026-11-apd-programs.sql.
 */

export type Tone = "gray" | "blue" | "teal" | "green" | "amber" | "red" | "violet";

/** One choice in an editable dropdown list. `done` marks a finished/closed state. */
export interface Choice {
  value: string;
  tone?: Tone;
  description?: string;
  hidden?: boolean;
  done?: boolean;
}

export type ListKey =
  | "project_status"
  | "apd_type"
  | "client_type"
  | "phase_status"
  | "deliverable_status"
  | "item_status"
  | "priority"
  | "level"
  | "evidence_status"
  | "evidence_category"
  | "meeting_type"
  | "team_role"
  | "key_date_kind"
  | "key_date_status"
  | "pricing_kind"
  | "pricing_status";

export type Entity = "project" | "deliverable" | "item" | "meeting" | "evidence" | "team" | "pricing" | "key_date";

export type FieldType = "text" | "textarea" | "number" | "currency" | "date" | "select" | "checkbox" | "url" | "person" | "ref";

/** A field shown in an add/edit form (built-in or created by an admin). */
export interface FieldSpec {
  key: string;
  label: string;
  type: FieldType;
  /** Editable list that supplies the choices for a select. */
  list?: ListKey;
  /** Fixed choices for a select (custom fields). */
  options?: string[];
  /** For type "ref": which reference list the page passes in (phases, deliverables, accounts, engagements). */
  ref?: string;
  required?: boolean;
  wide?: boolean;
  help?: string;
  /** Custom fields keep their values in the record's `custom` json. */
  custom?: boolean;
}

/** An admin-created field. */
export interface CustomFieldDef {
  id: string;
  entity: Entity;
  key: string;
  label: string;
  type: Exclude<FieldType, "ref" | "person"> | "person";
  options?: string[];
  help?: string;
  hidden?: boolean;
  showInTable?: boolean;
  /** Logs only: limit the field to these kinds (empty = all kinds). */
  kinds?: string[];
}

/** Optional built-in fields a log kind can show. */
export type ItemFieldKey =
  | "owner_name"
  | "due_date"
  | "status"
  | "priority"
  | "likelihood"
  | "impact"
  | "deliverable_id"
  | "decided_by"
  | "decision_date"
  | "resolution"
  | "client_visible";

/** A kind of log entry (blocker, decision, risk, …). Admins can rename, hide or add kinds. */
export interface KindDef {
  key: string;
  label: string;
  singular: string;
  tone: Tone;
  description?: string;
  hidden?: boolean;
  fields: ItemFieldKey[];
  /** Built-in kinds can't be deleted (only hidden). */
  builtIn?: boolean;
}

export type TabKey = "overview" | "plan" | "team" | "logs" | "meetings" | "evidence" | "reports" | "pricing" | "ai";
export type WidgetKey = "kpis" | "health" | "due" | "milestones" | "workload" | "blockers" | "evidence" | "decisions" | "pricing";

export interface LayoutEntry<K extends string> {
  key: K;
  label: string;
  hidden?: boolean;
}

export interface HealthSettings {
  greenAt: number;
  amberAt: number;
  weights: {
    overdueDeliverable: number;
    openBlocker: number;
    overdueAction: number;
    highRisk: number;
    unknownEvidence: number;
    missedKeyDate: number;
  };
}

export type AiFeature = "draft_plan" | "check_deliverable" | "find_missing" | "summarize_meeting" | "status_report";

export interface AiSettings {
  enabled: boolean;
  model: string;
  instructions: string;
  features: Record<AiFeature, boolean>;
}

/** One check in the APD process checklist (used by "Check against APD process"). */
export interface ApdRule {
  id: string;
  title: string;
  description?: string;
  citation?: string;
  /** APD types this applies to (empty = all). */
  apdTypes: string[];
  /** Words that suggest the topic is covered. */
  keywords: string[];
  hidden?: boolean;
}

export interface ApdSettings {
  lists: Record<ListKey, Choice[]>;
  kinds: KindDef[];
  fields: CustomFieldDef[];
  tabs: LayoutEntry<TabKey>[];
  widgets: LayoutEntry<WidgetKey>[];
  health: HealthSettings;
  ai: AiSettings;
  rules: ApdRule[];
}

export type SettingsSection = keyof ApdSettings;

/* ------------------------------ records ------------------------------ */

export type Custom = Record<string, unknown>;

export interface TemplateDeliverable {
  id: string;
  name: string;
  description?: string;
  owner_role?: string;
  /** Weeks after the phase starts that it's due. */
  due_week?: number | null;
  requires_approval?: boolean;
  checklist: string[];
}

export interface TemplatePhase {
  id: string;
  name: string;
  description?: string;
  weeks?: number | null;
  deliverables: TemplateDeliverable[];
}

export interface TemplateStructure {
  phases: TemplatePhase[];
  key_dates: { label: string; kind?: string }[];
  evidence: { claim: string; category?: string; importance?: string }[];
  items: { kind: string; title: string; details?: string; priority?: string }[];
  roles: string[];
}

export interface ApdTemplate {
  id: string;
  name: string;
  description: string | null;
  state: string | null;
  apd_type: string | null;
  structure: TemplateStructure;
  active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApdProject {
  id: string;
  template_id: string | null;
  name: string;
  code: string | null;
  state: string | null;
  agency_name: string | null;
  client_type: string | null;
  account_id: string | null;
  engagement_id: string | null;
  apd_type: string | null;
  current_phase: string | null;
  federal_fiscal_year: string | null;
  status: string | null;
  health_override: string | null;
  health_note: string | null;
  owner_name: string | null;
  start_date: string | null;
  target_date: string | null;
  summary: string | null;
  client_portal_enabled: boolean;
  custom: Custom;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApdKeyDate {
  id: string;
  project_id: string;
  label: string;
  kind: string | null;
  date: string | null;
  status: string | null;
  notes: string | null;
  custom: Custom;
  sort_order: number;
}

export interface ApdPhase {
  id: string;
  project_id: string;
  name: string;
  description: string | null;
  status: string | null;
  start_date: string | null;
  end_date: string | null;
  sort_order: number;
}

export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface ApdDeliverable {
  id: string;
  project_id: string;
  phase_id: string | null;
  name: string;
  description: string | null;
  owner_name: string | null;
  reviewer_name: string | null;
  approver_name: string | null;
  due_date: string | null;
  status: string | null;
  percent: number | null;
  version: string | null;
  link_url: string | null;
  checklist: ChecklistItem[];
  requires_approval: boolean;
  approved_by: string | null;
  approved_at: string | null;
  completed_at: string | null;
  client_visible: boolean;
  notes: string | null;
  custom: Custom;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ApdTeamMember {
  id: string;
  project_id: string;
  person_name: string;
  organization: string | null;
  role: string | null;
  responsibility: string | null;
  email: string | null;
  capacity_hours: number | null;
  custom: Custom;
  sort_order: number;
}

export interface ApdItem {
  id: string;
  project_id: string;
  kind: string;
  title: string;
  details: string | null;
  owner_name: string | null;
  due_date: string | null;
  status: string | null;
  priority: string | null;
  likelihood: string | null;
  impact: string | null;
  deliverable_id: string | null;
  meeting_id: string | null;
  decided_by: string | null;
  decision_date: string | null;
  resolution: string | null;
  source: string;
  client_visible: boolean;
  custom: Custom;
  closed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApdMeeting {
  id: string;
  project_id: string;
  title: string;
  meeting_type: string | null;
  meeting_date: string | null;
  attendees: string | null;
  agenda: string | null;
  notes: string | null;
  summary: string | null;
  summary_status: "none" | "draft" | "approved";
  summary_reviewed_by: string | null;
  custom: Custom;
  created_at: string;
}

export interface ApdEvidence {
  id: string;
  project_id: string;
  claim: string;
  category: string | null;
  status: string;
  importance: string | null;
  source: string | null;
  source_url: string | null;
  owner_name: string | null;
  due_date: string | null;
  verified_by: string | null;
  verified_at: string | null;
  deliverable_id: string | null;
  notes: string | null;
  origin: string;
  custom: Custom;
  created_at: string;
  updated_at: string;
}

export interface ApdReport {
  id: string;
  project_id: string;
  title: string;
  week_start: string | null;
  week_end: string | null;
  body: string | null;
  snapshot: Record<string, unknown>;
  status: "Draft" | "Approved";
  ai_assisted: boolean;
  approved_by: string | null;
  approved_at: string | null;
  client_visible: boolean;
  created_by: string | null;
  created_at: string;
}

export interface ApdPricingNote {
  id: string;
  project_id: string;
  kind: string | null;
  title: string;
  amount: number | null;
  due_date: string | null;
  status: string | null;
  notes: string | null;
  custom: Custom;
  created_at: string;
}

export interface ApdAiRun {
  id: string;
  project_id: string | null;
  feature: AiFeature;
  target_type: string | null;
  target_id: string | null;
  input_summary: string | null;
  output: unknown;
  model: string | null;
  status: "Needs review" | "Accepted" | "Partly accepted" | "Rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ApdActivity {
  id: string;
  project_id: string | null;
  message: string;
  actor_name: string | null;
  created_at: string;
}

/** Everything that belongs to one project. */
export interface ProjectBundle {
  project: ApdProject;
  keyDates: ApdKeyDate[];
  phases: ApdPhase[];
  deliverables: ApdDeliverable[];
  team: ApdTeamMember[];
  items: ApdItem[];
  meetings: ApdMeeting[];
  evidence: ApdEvidence[];
  reports: ApdReport[];
  pricing: ApdPricingNote[];
  aiRuns: ApdAiRun[];
  activity: ApdActivity[];
}
