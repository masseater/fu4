import type { Rule } from "#/fu4.ts";

import { events } from "./events.ts";
import { workflowCall } from "./workflow-call.ts";

/** @hime5 fu4-rules.trigger-rules.rules */
export const TRIGGER_RULES: Readonly<Record<string, Rule>> = {
  events,
  "workflow-call": workflowCall,
};
