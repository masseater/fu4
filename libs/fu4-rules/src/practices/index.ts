import { definePlugin } from "@r_masseater/fu4";
import type { Plugin } from "@r_masseater/fu4-rule-kit/engine";
import { NoKeys, settingsReader, strictRules } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { Result } from "effect";

import { defaultValue } from "./default-value.ts";
import { fullHistoryCheckout } from "./full-history-checkout.ts";
import { workflowCancel } from "./workflow-cancel.ts";

const read = settingsReader("practices", NoKeys)(Result.succeed);

/** @hime5 fu4-rules.practices.practices-plugin */
export const practicesPlugin: Plugin = definePlugin({
  rules: strictRules(read)({
    "workflow-cancel": workflowCancel,
    "full-history-checkout": fullHistoryCheckout,
    "default-value": defaultValue,
  }),
});
