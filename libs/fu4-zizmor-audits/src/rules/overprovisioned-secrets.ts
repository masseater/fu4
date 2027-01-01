import { matchesPattern } from "@r_masseater/fu4-expression-tree/contexts";
import type { Spanned } from "@r_masseater/fu4-expression-tree/model";
import { Array as Arr, Boolean as Bool, String as Str } from "effect";

import { secretAudit, total } from "./secret-count.ts";

const isSecrets = matchesPattern("secrets");

/** @hime5 fu4-zizmor-audits.rules.one */
const ONE = 1;

const isSecretsHead = (head: Spanned): boolean =>
  head.expr.type === "identifier" && Str.toLowerCase(head.expr.name) === "secrets";

const isDynamicIndex = (index: Spanned): boolean =>
  index.expr.type === "index" && index.expr.inner.expr.type !== "literal";

const isDynamicSecretIndex = (parts: readonly Spanned[]): boolean =>
  Arr.match(parts, {
    onEmpty: () => false,
    onNonEmpty: ([head, ...rest]) =>
      isSecretsHead(head) &&
      Arr.match(rest, {
        onEmpty: () => false,
        onNonEmpty: ([index, ...more]) => isDynamicIndex(index) && Arr.isReadonlyArrayEmpty(more),
      }),
  });

/** @hime5 fu4-zizmor-audits.rules.rule */
export const overprovisionedSecrets = secretAudit({
  ident: "overprovisioned-secrets",
  desc: "excessively provisioned secrets",
  message: "injects the entire secrets context into the runner",
  func: "tojson",
  hits: (arg: Spanned) => arg.expr.type === "context" && isSecrets(arg.expr),
  context:
    (count) =>
    (expr): number =>
      Bool.match(isDynamicSecretIndex(expr.parts), {
        onTrue: () => ONE,
        onFalse: () => total(count)(expr.parts),
      }),
});
