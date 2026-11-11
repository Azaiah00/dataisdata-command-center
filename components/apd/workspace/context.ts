import type { ApdSettings, CustomFieldDef, Entity, FieldSpec, ProjectBundle } from "@/lib/apd/types";
import type { RefOptions } from "../RecordDialog";
import { customToSpec } from "../RecordDialog";
import { CORE_FIELDS } from "@/lib/apd/defaults";
import { customFieldsFor } from "@/lib/apd/settings";

export interface WorkspaceCtx {
  s: ApdSettings;
  b: ProjectBundle;
  reload: () => Promise<void>;
  actor: string | null;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canPricing: { view: boolean; create: boolean; edit: boolean; delete: boolean };
  people: string[];
  refs: RefOptions;
  openTab: (key: string) => void;
}

/** Built-in fields + the admin's custom fields for a record type. */
export function fieldsFor(s: ApdSettings, entity: Entity, kind?: string): FieldSpec[] {
  return [...CORE_FIELDS[entity], ...customFieldsFor(s, entity, kind).map(customToSpec)];
}

export function tableCustomFields(s: ApdSettings, entity: Entity, kind?: string): CustomFieldDef[] {
  return customFieldsFor(s, entity, kind).filter((f) => f.showInTable);
}
