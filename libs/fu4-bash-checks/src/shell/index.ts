import type { Source, SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { visit } from "#/checks/index.ts";
import { sortedFindings } from "#/findings/index.ts";
import type { Finding, State } from "#/findings/index.ts";
import { cleanReads } from "#/flow/index.ts";
import { hasError } from "#/nodes/index.ts";
import { soundIn, unreadableIn } from "#/reading/index.ts";
import type { Unreadable } from "#/reading/index.ts";
import { associativeNames, unusedReported } from "#/variables/index.ts";

export { describeFinding } from "#/findings/index.ts";

/** @hime5 fu4-bash-checks.shell.literal-dollar */
const LITERAL_DOLLAR = "$\\";

/** @hime5 fu4-bash-checks.shell.masked-dollar */
const MASKED_DOLLAR = "_\\";

export const parseableScript = (script: string): string =>
  Str.replaceAll(LITERAL_DOLLAR, MASKED_DOLLAR)(script);

const findingsIn = (source: string, root: SyntaxNode): readonly Finding[] => {
  const findings: Finding[] = [];
  const assigned = new Map<string, Finding>();
  const used = new Set<string>();
  const state: State = {
    source,
    cleanReads: cleanReads(root),
    associative: associativeNames(root),
    add: (finding) => {
      findings.push(finding);
    },
    assign: (finding) => {
      assigned.set(finding.subject, finding);
    },
    use: (name) => {
      used.add(name);
    },
  };
  visit(state)(root);
  if (hasError(root)) {
    return sortedFindings(soundIn(root, findings));
  }
  const reported = unusedReported(root);
  const unused = pipe(
    Arr.fromIterable(assigned.values()),
    Arr.filter((finding) => !used.has(finding.subject) && reported(finding.subject)),
  );
  return sortedFindings([...findings, ...unused]);
};

const checkRoot =
  (source: string) =>
  (root: SyntaxNode): Result.Result<readonly Finding[], Unreadable> =>
    pipe(
      unreadableIn(source, root),
      Option.match({
        onNone: () => Result.succeed(findingsIn(source, root)),
        onSome: Result.fail,
      }),
    );

export const checkShell = (parsed: Source): Result.Result<readonly Finding[], Unreadable> =>
  pipe(
    Option.fromNullishOr(parsed.syntax),
    Option.match({ onNone: () => Result.succeed([]), onSome: checkRoot(parsed.text) }),
  );
