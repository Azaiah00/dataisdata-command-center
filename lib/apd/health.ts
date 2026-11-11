/**
 * Project health — worked out by plain code from the project's records (never by AI).
 * Weights and thresholds are editable in Admin → APD Customization → Health rules.
 */
import { isDone, kindOf } from "./settings";
import { isOverdue, today } from "./data";
import type { ApdDeliverable, ApdEvidence, ApdItem, ApdKeyDate, ApdProject, ApdSettings, Tone } from "./types";

export type HealthLevel = "On track" | "At risk" | "Off track";

export interface Health {
  score: number;
  level: HealthLevel;
  tone: Tone;
  reasons: string[];
  overridden: boolean;
  counts: {
    overdueDeliverables: number;
    openBlockers: number;
    overdueActions: number;
    highRisks: number;
    unknownEvidence: number;
    missedKeyDates: number;
  };
}

const LEVEL_TONE: Record<HealthLevel, Tone> = { "On track": "green", "At risk": "amber", "Off track": "red" };
export const HEALTH_LEVELS: HealthLevel[] = ["On track", "At risk", "Off track"];

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function computeHealth(
  s: ApdSettings,
  project: Pick<ApdProject, "health_override" | "health_note">,
  deliverables: ApdDeliverable[],
  items: ApdItem[],
  evidence: ApdEvidence[],
  keyDates: ApdKeyDate[]
): Health {
  const w = s.health.weights;
  const itemDone = (i: ApdItem) => isDone(s, "item_status", i.status);
  const overdueDeliverables = deliverables.filter((d) => isOverdue(d.due_date, isDone(s, "deliverable_status", d.status))).length;
  const openBlockers = items.filter((i) => i.kind === "blocker" && !itemDone(i)).length;
  const overdueActions = items.filter((i) => i.kind !== "blocker" && i.kind !== "risk" && isOverdue(i.due_date, itemDone(i))).length;
  const highRisks = items.filter((i) => i.kind === "risk" && !itemDone(i) && (i.likelihood === "High" || i.impact === "High" || i.priority === "Critical")).length;
  const unknownEvidence = evidence.filter((e) => !isDone(s, "evidence_status", e.status) && (e.importance === "Critical" || e.importance === "High")).length;
  const missedKeyDates = keyDates.filter((k) => k.date && k.date < today() && !isDone(s, "key_date_status", k.status)).length;

  const reasons: string[] = [];
  if (overdueDeliverables) reasons.push(`${plural(overdueDeliverables, "deliverable")} overdue`);
  if (openBlockers) reasons.push(`${plural(openBlockers, "open " + kindOf(s, "blocker").singular.toLowerCase())}`);
  if (overdueActions) reasons.push(`${plural(overdueActions, "overdue log item")}`);
  if (highRisks) reasons.push(`${plural(highRisks, "high risk")}`);
  if (unknownEvidence) reasons.push(`${plural(unknownEvidence, "important fact")} not verified`);
  if (missedKeyDates) reasons.push(`${plural(missedKeyDates, "key date")} passed without being marked done`);

  const penalty =
    overdueDeliverables * w.overdueDeliverable +
    openBlockers * w.openBlocker +
    overdueActions * w.overdueAction +
    highRisks * w.highRisk +
    unknownEvidence * w.unknownEvidence +
    missedKeyDates * w.missedKeyDate;
  const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  let level: HealthLevel = score >= s.health.greenAt ? "On track" : score >= s.health.amberAt ? "At risk" : "Off track";
  const override = HEALTH_LEVELS.find((l) => l === project.health_override);
  if (override) {
    level = override;
    reasons.unshift(`Set manually${project.health_note ? `: ${project.health_note}` : ""}`);
  }
  if (!reasons.length) reasons.push("Nothing overdue or blocked");
  return {
    score,
    level,
    tone: LEVEL_TONE[level],
    reasons,
    overridden: !!override,
    counts: { overdueDeliverables, openBlockers, overdueActions, highRisks, unknownEvidence, missedKeyDates },
  };
}
