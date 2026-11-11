"use client";

import { useState } from "react";
import { toast } from "sonner";
import { callApdAi, type AiResult } from "@/lib/apd/ai";
import type { AiFeature } from "@/lib/apd/types";
import type { WorkspaceCtx } from "./context";

/** Run an AI assist with a busy flag and friendly errors. Returns null on failure. */
export function useAi(ctx: WorkspaceCtx) {
  const [busy, setBusy] = useState<string | null>(null);
  async function run<T>(feature: AiFeature, input: unknown, opts: { key?: string; summary: string; targetType?: string; targetId?: string | null }): Promise<AiResult<T> | null> {
    setBusy(opts.key || feature);
    try {
      return await callApdAi<T>(feature, input, ctx.s, {
        projectId: ctx.b.project.id,
        targetType: opts.targetType,
        targetId: opts.targetId,
        summary: opts.summary,
        actor: ctx.actor,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The AI request failed.");
      return null;
    } finally {
      setBusy(null);
    }
  }
  const enabled = (f: AiFeature) => ctx.s.ai.enabled && ctx.s.ai.features[f];
  return { busy, run, enabled };
}
