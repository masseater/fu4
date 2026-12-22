import { definePlugin } from "#/fu4.ts";
import type { Plugin } from "#/fu4.ts";

import { defaultValue } from "./default-value.ts";
import { fullHistoryCheckout } from "./full-history-checkout.ts";
import { workflowCancel } from "./workflow-cancel.ts";

/** @hime5 fu4-rules.check-practices.practices-plugin */
export const practicesPlugin: Plugin = definePlugin({
  rules: {
    "workflow-cancel": workflowCancel,
    "full-history-checkout": fullHistoryCheckout,
    "default-value": defaultValue,
  },
});
