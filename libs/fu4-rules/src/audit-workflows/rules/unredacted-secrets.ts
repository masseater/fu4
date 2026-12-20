import { secretAudit, total } from "#/audit-workflows/secret-count.ts";
import { childOf } from "#/expression-tree/index.ts";
import type { Spanned } from "#/expression-tree/index.ts";

const isSecret = childOf("secrets");

/** @hime5 fu4-rules.unredacted-secrets.audit */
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
