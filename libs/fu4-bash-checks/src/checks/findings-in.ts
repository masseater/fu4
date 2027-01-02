import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, pipe } from "effect";

import type { Finding } from "#/findings/index.ts";
import { hasError } from "#/nodes/index.ts";
import { soundIn } from "#/reading/index.ts";

import { cleanReads } from "./flow/index.ts";
import { sortedFindings } from "./order.ts";
import { findingAt } from "./state.ts";
import type { State } from "./state.ts";
import { associativeNames, unusedReported } from "./variable-names.ts";
import { visit } from "./visit.ts";

export const findingsIn = (root: SyntaxNode): readonly Finding[] => {
  const findings: Finding[] = [];
  const assigned = new Map<string, Finding>();
  const used = new Set<string>();
  const state: State = {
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
    write: (write) => {
      if (write.reads) {
        state.use(write.name);
      } else {
        state.assign(findingAt("unusedVariable")(write, write.name));
      }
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
