import { childOf } from "@r_masseater/fu4-expression-tree/contexts";
import type { Spanned } from "@r_masseater/fu4-expression-tree/model";

import { secretAudit, total } from "./secret-count.ts";

const isSecret = childOf("secrets");

/** @hime5 fu4-zizmor-audits.rules.unredacted-secrets-audit */
export const unredactedSecrets = secretAudit({
  ident: "unredacted-secrets",
  desc: "leaked secret values",
  message: "bypasses secret redaction",
  func: "fromjson",
  hits: (arg: Spanned) => arg.expr.type === "context" && isSecret(arg.expr),
  context:
    (count) =>
    (expr): number =>
      total(count)(expr.parts),
});
