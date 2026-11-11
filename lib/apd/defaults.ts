/**
 * APD Programs — built-in defaults.
 *
 * Everything here can be changed by an Owner/Admin in Admin → APD Customization; these are only the
 * starting values (and what "Reset to default" goes back to). The APD content (rules, starter template,
 * starter evidence questions) is a starting point that must be confirmed against current CMS guidance
 * and the state's own process — every starter fact enters the evidence log as "Unknown".
 */
import type {
  AiFeature,
  ApdRule,
  ApdSettings,
  Choice,
  Entity,
  FieldSpec,
  HealthSettings,
  ItemFieldKey,
  KindDef,
  LayoutEntry,
  ListKey,
  TabKey,
  TemplateStructure,
  WidgetKey,
} from "./types";

const c = (value: string, tone?: Choice["tone"], done?: boolean, description?: string): Choice => ({ value, tone, done, description });

export const LIST_LABELS: Record<ListKey, { label: string; help: string }> = {
  project_status: { label: "Project status", help: "Where the whole project stands." },
  apd_type: { label: "APD type", help: "The kind of Advance Planning Document the project produces." },
  client_type: { label: "Client relationship", help: "How DataIsData is engaged on the project." },
  phase_status: { label: "Phase status", help: "Status of each project phase." },
  deliverable_status: { label: "Deliverable status", help: "Columns on the deliverables board. Mark finished states as Done." },
  item_status: { label: "Log status", help: "Status for blockers, decisions, risks, actions, approvals and other logs." },
  priority: { label: "Priority / importance", help: "Used by logs and the evidence log." },
  level: { label: "Likelihood / impact", help: "Used to rate risks." },
  evidence_status: { label: "Evidence status", help: "Verified-versus-unknown states. Mark the verified state(s) as Done." },
  evidence_category: { label: "Evidence category", help: "Group evidence by topic." },
  meeting_type: { label: "Meeting type", help: "Kinds of meetings." },
  team_role: { label: "Team role", help: "Roles people play on a project." },
  key_date_kind: { label: "Key date type", help: "What a key date is." },
  key_date_status: { label: "Key date status", help: "Whether a date is planned, confirmed or done." },
  pricing_kind: { label: "Pricing note type", help: "Kinds of payment / pricing notes." },
  pricing_status: { label: "Pricing note status", help: "Where a payment or pricing item stands." },
};

export const DEFAULT_LISTS: Record<ListKey, Choice[]> = {
  project_status: [
    c("Planning", "blue"),
    c("Active", "teal"),
    c("On hold", "amber"),
    c("Submitted to CMS", "violet"),
    c("Approved", "green", true),
    c("Closed", "gray", true),
  ],
  apd_type: [
    c("Planning APD (PAPD)", "blue", false, "Requests funding to plan a system project."),
    c("Implementation APD (IAPD)", "teal", false, "Requests funding to design, develop and implement a system."),
    c("Operational APD (OAPD)", "violet", false, "Requests funding to operate a system."),
    c("Annual APD Update (APDU)", "amber", false, "Yearly update to an approved APD."),
    c("As-Needed APD Update", "amber", false, "Update for significant changes between annual updates."),
    c("Other / To be confirmed", "gray"),
  ],
  client_type: [c("State agency (direct)", "teal"), c("Subcontract to a prime", "blue"), c("Partner / teaming", "violet")],
  phase_status: [c("Not started", "gray"), c("In progress", "blue"), c("Complete", "green", true)],
  deliverable_status: [
    c("Not started", "gray"),
    c("In progress", "blue"),
    c("In review", "violet"),
    c("Needs changes", "amber"),
    c("Blocked", "red"),
    c("Approved", "green", true),
  ],
  item_status: [c("Open", "blue"), c("In progress", "teal"), c("Waiting", "amber"), c("Decided", "green", true), c("Resolved", "green", true), c("Closed", "gray", true)],
  priority: [c("Critical", "red"), c("High", "amber"), c("Medium", "blue"), c("Low", "gray")],
  level: [c("High", "red"), c("Medium", "amber"), c("Low", "green")],
  evidence_status: [
    c("Verified", "green", true, "Confirmed from a named source."),
    c("Unknown", "amber", false, "Not confirmed yet."),
    c("Assumed", "blue", false, "Working assumption — needs confirmation."),
    c("Disputed", "red", false, "Sources disagree."),
  ],
  evidence_category: [
    c("Federal requirement", "violet"),
    c("State process", "teal"),
    c("Funding / budget", "amber"),
    c("Schedule", "blue"),
    c("Scope / requirements", "gray"),
    c("Stakeholders", "gray"),
  ],
  meeting_type: [c("Kickoff", "teal"), c("Weekly status", "blue"), c("Working session", "gray"), c("Client review", "violet"), c("CMS call", "amber"), c("Internal", "gray")],
  team_role: [
    c("Project Lead"),
    c("APD Author"),
    c("Financial Analyst"),
    c("Reviewer / QA"),
    c("State Project Sponsor"),
    c("State Program SME"),
    c("State Fiscal Officer"),
    c("CMS State Officer"),
  ],
  key_date_kind: [c("Milestone", "teal"), c("Deadline", "red"), c("Submission", "violet"), c("Approval", "green"), c("Meeting", "blue")],
  key_date_status: [c("Planned", "blue"), c("Confirmed", "teal"), c("Done", "green", true), c("Missed", "red"), c("Moved", "amber")],
  pricing_kind: [c("Rate", "teal"), c("Milestone payment", "violet"), c("Invoice", "blue"), c("Payment terms", "gray"), c("Estimate", "amber"), c("Note", "gray")],
  pricing_status: [c("Proposed", "gray"), c("Agreed", "teal"), c("Invoiced", "blue"), c("Paid", "green", true), c("Overdue", "red")],
};

const k = (key: string, label: string, singular: string, tone: KindDef["tone"], fields: ItemFieldKey[], description: string): KindDef => ({
  key,
  label,
  singular,
  tone,
  fields,
  description,
  builtIn: true,
});

export const DEFAULT_KINDS: KindDef[] = [
  k("action", "Next actions", "Action", "teal", ["owner_name", "due_date", "status", "priority", "deliverable_id", "client_visible"], "Who does what by when."),
  k("blocker", "Blockers", "Blocker", "red", ["owner_name", "due_date", "status", "priority", "deliverable_id", "resolution"], "Things stopping work right now."),
  k("decision", "Decisions", "Decision", "violet", ["decided_by", "decision_date", "status", "deliverable_id", "resolution", "client_visible"], "What was decided, by whom and when."),
  k("risk", "Risks", "Risk", "amber", ["owner_name", "status", "likelihood", "impact", "resolution", "deliverable_id"], "Things that could go wrong, and the plan if they do."),
  k("dependency", "Dependencies", "Dependency", "blue", ["owner_name", "due_date", "status", "deliverable_id"], "What we're waiting on from others."),
  k("approval", "Approvals", "Approval", "green", ["owner_name", "due_date", "status", "decided_by", "decision_date", "deliverable_id", "client_visible"], "Sign-offs needed and received."),
  k("issue", "Issues", "Issue", "gray", ["owner_name", "due_date", "status", "priority", "resolution"], "Problems to resolve."),
];

export const DEFAULT_TABS: LayoutEntry<TabKey>[] = [
  { key: "overview", label: "Overview" },
  { key: "plan", label: "Phases & deliverables" },
  { key: "logs", label: "Logs" },
  { key: "evidence", label: "Evidence" },
  { key: "meetings", label: "Meetings" },
  { key: "team", label: "Team" },
  { key: "reports", label: "Weekly reports" },
  { key: "pricing", label: "Pricing & payments" },
  { key: "ai", label: "AI history" },
];

export const DEFAULT_WIDGETS: LayoutEntry<WidgetKey>[] = [
  { key: "kpis", label: "Headline numbers" },
  { key: "health", label: "Project health" },
  { key: "due", label: "This week" },
  { key: "milestones", label: "Milestones & key dates" },
  { key: "workload", label: "Workload by person" },
  { key: "blockers", label: "Open blockers" },
  { key: "evidence", label: "Verified vs unknown" },
  { key: "decisions", label: "Recent decisions" },
  { key: "pricing", label: "Pricing & payments" },
];

export const DEFAULT_HEALTH: HealthSettings = {
  greenAt: 75,
  amberAt: 50,
  weights: { overdueDeliverable: 8, openBlocker: 10, overdueAction: 4, highRisk: 5, unknownEvidence: 2, missedKeyDate: 10 },
};

export const AI_FEATURES: { key: AiFeature; label: string; description: string }[] = [
  { key: "draft_plan", label: "Draft project plan", description: "Suggests phases, deliverables, risks and open questions for a project." },
  { key: "check_deliverable", label: "Check deliverable against APD process", description: "Reviews a deliverable against the APD checklist below." },
  { key: "find_missing", label: "Identify missing information", description: "Looks for gaps and turns them into evidence questions." },
  { key: "summarize_meeting", label: "Summarize meetings", description: "Turns meeting notes into a summary, decisions and actions." },
  { key: "status_report", label: "Draft status reports", description: "Writes the narrative for the weekly status report." },
];

export const DEFAULT_AI = {
  enabled: true,
  model: "claude-sonnet-4-5",
  instructions:
    "Write in plain, professional language for state Medicaid program staff. Be specific and brief. Never invent facts, dates, names, regulations or dollar amounts — say what is unknown instead.",
  features: { draft_plan: true, check_deliverable: true, find_missing: true, summarize_meeting: true, status_report: true },
};

const r = (id: string, title: string, keywords: string[], description: string, citation?: string, apdTypes: string[] = []): ApdRule => ({ id, title, keywords, description, citation, apdTypes });
const IAPD = "Implementation APD (IAPD)";
const PAPD = "Planning APD (PAPD)";
const APDU = "Annual APD Update (APDU)";
const ASNEEDED = "As-Needed APD Update";

/** Starter APD process checklist. Confirm each item against current CMS guidance before relying on it. */
export const DEFAULT_RULES: ApdRule[] = [
  r("needs", "Statement of needs and objectives", ["need", "objective", "problem"], "Describes the problem, the need and what the project will achieve.", "45 CFR 95.610"),
  r("alternatives", "Requirements analysis, feasibility and alternatives", ["alternative", "feasibility", "requirements analysis"], "Shows the options considered and why the chosen approach was selected.", "45 CFR 95.610", [IAPD, PAPD]),
  r("cba", "Cost-benefit analysis", ["cost-benefit", "cost benefit", "benefit", "return on investment"], "Compares costs with expected benefits.", "45 CFR 95.610", [IAPD]),
  r("pmp", "Project management plan", ["project management", "organization", "staffing", "governance", "responsib"], "Who runs the project, how, and with what resources.", "45 CFR 95.610"),
  r("schedule", "Proposed activity schedule and milestones", ["schedule", "milestone", "timeline"], "Major activities and their dates."),
  r("budget", "Proposed budget by federal fiscal year", ["budget", "federal fiscal year", "ffy", "quarter"], "Costs by year (and quarter where required). Dollar figures must come from the budget workbook, not from AI."),
  r("cost_allocation", "Cost allocation", ["cost allocation", "allocation methodology", "shared cost"], "How shared costs are split between programs.", "45 CFR 95.610"),
  r("ffp", "Federal share (FFP) by activity", ["ffp", "federal financial participation", "federal share", "match rate", "90%", "75%", "50%"], "Which federal match rate applies to each cost. Confirm rates with CMS guidance.", "42 CFR 433 Subpart C"),
  r("assurances", "Assurances", ["assurance", "access to records", "software ownership", "license", "procurement standard"], "Required assurances (procurement standards, access to records, software rights, safeguarding information).", "45 CFR 95.610"),
  r("security", "Security and privacy", ["security", "privacy", "hipaa", "safeguard", "phi"], "How data and systems are protected."),
  r("standards", "Conditions and standards for enhanced funding", ["conditions and standards", "433.112", "modular", "reuse", "interoperab", "mita"], "Alignment with the CMS conditions and standards (modularity, MITA, reuse, interoperability).", "42 CFR 433.112", [IAPD, ASNEEDED, APDU]),
  r("outcomes", "Outcomes and performance metrics", ["outcome", "metric", "kpi", "measure", "certification"], "The outcomes the system will deliver and how they'll be measured (outcomes-based certification)."),
  r("procurement", "Procurement / RFP and contract approval", ["rfp", "procurement", "contract", "solicitation"], "Planned procurements and any CMS prior approval they need."),
  r("progress", "Progress since the last approved APD", ["progress", "accomplish", "prior", "previous", "variance"], "What was done, spent and changed since the last approval.", undefined, [APDU, ASNEEDED]),
];

/* ------------------------------ starter template ------------------------------ */

let seq = 0;
const id = (p: string) => `${p}-${++seq}`;
const d = (name: string, owner_role: string, due_week: number | null, checklist: string[], opts: { description?: string; requires_approval?: boolean } = {}) => ({
  id: id("d"),
  name,
  owner_role,
  due_week,
  checklist,
  ...opts,
});

export const STARTER_TEMPLATE_NAME = "Medicaid APD — Standard (Virginia starter)";

export function starterStructure(): TemplateStructure {
  seq = 0;
  return {
    roles: ["Project Lead", "APD Author", "Financial Analyst", "Reviewer / QA", "State Project Sponsor", "State Program SME", "State Fiscal Officer"],
    phases: [
      {
        id: id("p"),
        name: "Initiation & discovery",
        weeks: 2,
        description: "Confirm scope, people, APD type and timeline.",
        deliverables: [
          d("Project charter", "Project Lead", 1, ["Scope and objectives agreed", "APD type confirmed", "Sponsor named"], { requires_approval: true }),
          d("Stakeholder list & responsibility matrix", "Project Lead", 1, ["State sponsor, SMEs and fiscal contact listed", "Who reviews and who approves is clear"]),
          d("Kickoff meeting", "Project Lead", 1, ["Agenda sent", "Notes and actions recorded"]),
          d("Document & data inventory", "APD Author", 2, ["Last approved APD collected (if any)", "Cost data sources identified", "Prior CMS correspondence collected"]),
        ],
      },
      {
        id: id("p"),
        name: "Requirements & planning",
        weeks: 3,
        description: "Needs, alternatives, budget inputs and schedule.",
        deliverables: [
          d("Needs & objectives statement", "APD Author", 1, ["Problem statement", "Objectives", "Program impact"]),
          d("Alternatives analysis", "APD Author", 2, ["Options listed", "Recommendation and rationale"]),
          d("Budget inputs & cost allocation approach", "Financial Analyst", 3, ["Costs by FFY / quarter", "Cost allocation method", "Match rates confirmed with source"]),
          d("Project schedule & milestones", "Project Lead", 3, ["Major activities", "Dependencies", "Key dates entered in the portal"]),
        ],
      },
      {
        id: id("p"),
        name: "APD drafting",
        weeks: 4,
        description: "Write the APD and assemble the budget tables.",
        deliverables: [
          d("APD narrative — draft 1", "APD Author", 2, ["All required sections present", "Evidence log has no open critical unknowns"]),
          d("Budget tables", "Financial Analyst", 3, ["Totals tie to the workbook", "Federal / state shares calculated by the workbook"]),
          d("Assurances, security & standards sections", "APD Author", 3, ["Assurances", "Security and privacy", "Conditions and standards"]),
          d("APD — final draft for state review", "APD Author", 4, ["QA review complete", "Comments resolved"], { requires_approval: true }),
        ],
      },
      {
        id: id("p"),
        name: "State review & approval",
        weeks: 2,
        description: "Internal state review and sign-off.",
        deliverables: [
          d("State review comments resolved", "APD Author", 1, ["Comment log complete"]),
          d("State sign-off", "State Project Sponsor", 2, ["Signed / approved in writing"], { requires_approval: true }),
        ],
      },
      {
        id: id("p"),
        name: "CMS submission & response",
        weeks: 8,
        description: "Submit, answer CMS questions and record the decision.",
        deliverables: [
          d("Submission package sent to CMS", "Project Lead", 1, ["Cover letter", "APD", "Budget tables", "Submission date recorded"]),
          d("CMS questions log & responses", "APD Author", 6, ["Each question answered", "Responses approved by the state"]),
          d("CMS approval recorded", "Project Lead", 8, ["Approval letter saved", "Approved amounts recorded"], { requires_approval: true }),
        ],
      },
      {
        id: id("p"),
        name: "Updates & closeout",
        weeks: 4,
        description: "Status reporting, updates and lessons learned.",
        deliverables: [
          d("Annual / as-needed update plan", "Project Lead", 2, ["Update due date confirmed", "Triggers for an as-needed update listed"]),
          d("Lessons learned", "Project Lead", 4, ["What to reuse in the template next time"]),
        ],
      },
    ],
    key_dates: [
      { label: "Kickoff", kind: "Meeting" },
      { label: "Draft APD to state", kind: "Milestone" },
      { label: "State approval", kind: "Approval" },
      { label: "CMS submission", kind: "Submission" },
      { label: "CMS response expected", kind: "Deadline" },
      { label: "CMS approval received", kind: "Approval" },
      { label: "Next annual update due", kind: "Deadline" },
    ],
    evidence: [
      { claim: "Which APD type this project requires", category: "Federal requirement", importance: "Critical" },
      { claim: "Federal match rate(s) that apply to each cost category", category: "Funding / budget", importance: "Critical" },
      { claim: "CMS submission deadline and expected review time", category: "Schedule", importance: "High" },
      { claim: "Name of the CMS state officer / analyst for this APD", category: "Stakeholders", importance: "Medium" },
      { claim: "State's internal approval steps and who signs", category: "State process", importance: "High" },
      { claim: "Last approved APD baseline (date and amounts)", category: "Funding / budget", importance: "High" },
      { claim: "Cost allocation methodology in use", category: "Funding / budget", importance: "High" },
      { claim: "Whether any procurement needs CMS prior approval", category: "Federal requirement", importance: "Medium" },
      { claim: "Required format / template the state uses for APDs", category: "State process", importance: "Medium" },
    ],
    items: [
      { kind: "action", title: "Confirm APD type, scope and submission timeline with the state sponsor", priority: "High" },
      { kind: "risk", title: "CMS review takes longer than planned", details: "Plan for follow-up questions; keep the response team available.", priority: "Medium" },
      { kind: "risk", title: "Cost data arrives late or incomplete", priority: "High" },
      { kind: "dependency", title: "State provides last approved APD and budget workbook", priority: "High" },
    ],
  };
}

export const DEFAULT_SETTINGS: ApdSettings = {
  lists: DEFAULT_LISTS,
  kinds: DEFAULT_KINDS,
  fields: [],
  tabs: DEFAULT_TABS,
  widgets: DEFAULT_WIDGETS,
  health: DEFAULT_HEALTH,
  ai: DEFAULT_AI,
  rules: DEFAULT_RULES,
};

/* ------------------------------ built-in form fields ------------------------------ */

export const ITEM_FIELD_SPECS: Record<ItemFieldKey, FieldSpec> = {
  owner_name: { key: "owner_name", label: "Owner", type: "person" },
  due_date: { key: "due_date", label: "Due", type: "date" },
  status: { key: "status", label: "Status", type: "select", list: "item_status" },
  priority: { key: "priority", label: "Priority", type: "select", list: "priority" },
  likelihood: { key: "likelihood", label: "Likelihood", type: "select", list: "level" },
  impact: { key: "impact", label: "Impact", type: "select", list: "level" },
  deliverable_id: { key: "deliverable_id", label: "Related deliverable", type: "ref", ref: "deliverables" },
  decided_by: { key: "decided_by", label: "Decided / approved by", type: "person" },
  decision_date: { key: "decision_date", label: "Decision date", type: "date" },
  resolution: { key: "resolution", label: "Resolution / response plan", type: "textarea", wide: true },
  client_visible: { key: "client_visible", label: "Share with client (future client login)", type: "checkbox", wide: true },
};

export const ITEM_FIELD_LABELS: Record<ItemFieldKey, string> = Object.fromEntries(
  Object.entries(ITEM_FIELD_SPECS).map(([key, s]) => [key, s.label])
) as Record<ItemFieldKey, string>;

export const CORE_FIELDS: Record<Entity, FieldSpec[]> = {
  project: [
    { key: "name", label: "Project name", type: "text", required: true, wide: true },
    { key: "code", label: "Project code", type: "text" },
    { key: "status", label: "Status", type: "select", list: "project_status" },
    { key: "state", label: "State", type: "text" },
    { key: "agency_name", label: "Agency", type: "text" },
    { key: "client_type", label: "Client relationship", type: "select", list: "client_type" },
    { key: "apd_type", label: "APD type", type: "select", list: "apd_type" },
    { key: "current_phase", label: "Current phase", type: "ref", ref: "phaseNames" },
    { key: "federal_fiscal_year", label: "Federal fiscal year(s)", type: "text", help: "e.g. FFY 2027" },
    { key: "owner_name", label: "Project lead", type: "person" },
    { key: "start_date", label: "Start date", type: "date" },
    { key: "target_date", label: "Target completion", type: "date" },
    { key: "account_id", label: "CRM account", type: "ref", ref: "accounts" },
    { key: "engagement_id", label: "Engagement", type: "ref", ref: "engagements" },
    { key: "summary", label: "Summary", type: "textarea", wide: true },
    { key: "client_portal_enabled", label: "Client login access (coming soon — saves the choice only)", type: "checkbox", wide: true },
  ],
  deliverable: [
    { key: "name", label: "Deliverable", type: "text", required: true, wide: true },
    { key: "phase_id", label: "Phase", type: "ref", ref: "phases" },
    { key: "status", label: "Status", type: "select", list: "deliverable_status" },
    { key: "owner_name", label: "Owner (responsible)", type: "person" },
    { key: "reviewer_name", label: "Reviewer", type: "person" },
    { key: "approver_name", label: "Approver", type: "person" },
    { key: "due_date", label: "Due", type: "date" },
    { key: "percent", label: "% complete", type: "number" },
    { key: "version", label: "Version", type: "text" },
    { key: "link_url", label: "Document link", type: "url" },
    { key: "description", label: "Description", type: "textarea", wide: true },
    { key: "notes", label: "Notes", type: "textarea", wide: true },
    { key: "requires_approval", label: "Needs formal approval", type: "checkbox" },
    { key: "client_visible", label: "Share with client (future client login)", type: "checkbox" },
  ],
  item: [
    { key: "title", label: "Title", type: "text", required: true, wide: true },
    { key: "details", label: "Details", type: "textarea", wide: true },
  ],
  meeting: [
    { key: "title", label: "Meeting", type: "text", required: true, wide: true },
    { key: "meeting_type", label: "Type", type: "select", list: "meeting_type" },
    { key: "meeting_date", label: "Date", type: "date" },
    { key: "attendees", label: "Attendees", type: "text", wide: true },
    { key: "agenda", label: "Agenda", type: "textarea", wide: true },
    { key: "notes", label: "Notes", type: "textarea", wide: true, help: "Don't paste patient information (PHI)." },
  ],
  evidence: [
    { key: "claim", label: "Fact / question", type: "text", required: true, wide: true },
    { key: "status", label: "Status", type: "select", list: "evidence_status" },
    { key: "category", label: "Category", type: "select", list: "evidence_category" },
    { key: "importance", label: "Importance", type: "select", list: "priority" },
    { key: "owner_name", label: "Who will confirm it", type: "person" },
    { key: "due_date", label: "Confirm by", type: "date" },
    { key: "source", label: "Source (document, person, regulation)", type: "text", wide: true },
    { key: "source_url", label: "Source link", type: "url", wide: true },
    { key: "deliverable_id", label: "Related deliverable", type: "ref", ref: "deliverables" },
    { key: "notes", label: "Notes", type: "textarea", wide: true },
  ],
  team: [
    { key: "person_name", label: "Name", type: "text", required: true },
    { key: "organization", label: "Organization", type: "text" },
    { key: "role", label: "Role", type: "select", list: "team_role" },
    { key: "email", label: "Email", type: "text" },
    { key: "capacity_hours", label: "Hours / week on project", type: "number" },
    { key: "responsibility", label: "Responsibilities", type: "textarea", wide: true },
  ],
  pricing: [
    { key: "title", label: "Title", type: "text", required: true, wide: true },
    { key: "kind", label: "Type", type: "select", list: "pricing_kind" },
    { key: "status", label: "Status", type: "select", list: "pricing_status" },
    { key: "amount", label: "Amount", type: "currency" },
    { key: "due_date", label: "Due / effective date", type: "date" },
    { key: "notes", label: "Notes", type: "textarea", wide: true },
  ],
  key_date: [
    { key: "label", label: "What", type: "text", required: true, wide: true },
    { key: "date", label: "Date", type: "date" },
    { key: "kind", label: "Type", type: "select", list: "key_date_kind" },
    { key: "status", label: "Status", type: "select", list: "key_date_status" },
    { key: "notes", label: "Notes", type: "textarea", wide: true },
  ],
};

export const ENTITY_LABELS: Record<Entity, string> = {
  project: "Projects",
  deliverable: "Deliverables",
  item: "Logs (blockers, decisions, risks …)",
  meeting: "Meetings",
  evidence: "Evidence log",
  team: "Team members",
  pricing: "Pricing & payment notes",
  key_date: "Key dates",
};
