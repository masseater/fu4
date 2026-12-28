import { Result } from "effect";

import { definePlugin } from "#/fu4.ts";
import type { Plugin } from "#/fu4.ts";
import { NoKeys, settingsReader, strictRules } from "#/plugin-settings.ts";

import { defaultValue } from "./default-value.ts";
import { fullHistoryCheckout } from "./full-history-checkout.ts";
import { workflowCancel } from "./workflow-cancel.ts";

const read = settingsReader("practices", NoKeys)(Result.succeed);

/** @hime5 fu4-rules.check-practices.practices-plugin */
export const practicesPlugin: Plugin = definePlugin({
  rules: strictRules(read)({
    "workflow-cancel": workflowCancel,
    "full-history-checkout": fullHistoryCheckout,
    "default-value": defaultValue,
  }),
});
