import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { describePosition } from "@r_masseater/fu4-rule-kit/yaml";
import { isBefore } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findingRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { Job } from "@r_masseater/fu4-workflow-model/workflow-tree";
import {
  Array as Arr,
  Function as Fn,
  Option,
  Order,
  pipe,
  Record as Rec,
  String as Str,
} from "effect";

import { findCycle } from "./cycle.ts";
import type { Cycle } from "./cycle.ts";

/** @hime5 fu4-actionlint-rules.job-rules.node */
interface Node {
  readonly id: string;
  readonly needs: readonly string[];
  readonly position: Text;
}

const needIds = (needs: readonly Text[]): readonly string[] =>
  pipe(
    needs,
    Arr.map((need) => Str.toLowerCase(need.value)),
    Arr.filter(Str.isNonEmpty),
  );

const checkNeeds = ({ needs }: Job): readonly Finding[] =>
  pipe(
    needs,
    Arr.filter((need, index) =>
      Arr.contains(needIds(Arr.take(needs, index)), Str.toLowerCase(need.value)),
    ),
    Arr.map((need) => ({
      at: need,
      message: `job ID ${quote(need.value)} duplicates in "needs" section. note that job ID is case insensitive`,
    })),
  );

const nodesOf = (jobs: readonly Job[]): readonly Node[] =>
  pipe(
    jobs,
    Arr.map((job) => ({
      id: Str.toLowerCase(job.id.value),
      needs: Arr.dedupe(needIds(job.needs)),
      position: job.id,
    })),
    Arr.filter(({ id }) => Str.isNonEmpty(id)),
  );

const checkDuplicates = (nodes: readonly Node[]): readonly Finding[] =>
  pipe(
    nodes,
    Arr.flatMap(({ id, position }, index) =>
      pipe(
        Arr.take(nodes, index),
        Arr.findLast((previous) => previous.id === id),
        Option.toArray,
        Arr.map((previous) => ({
          at: position,
          message: `job ID ${quote(position.value)} duplicates. previously defined at ${describePosition(previous.position)}. note that job ID is case insensitive`,
        })),
      ),
    ),
  );

const startOf = (nodes: readonly Node[], cycle: Cycle): number => {
  let start = cycle.from;
  for (const node of cycle.members) {
    if (isBefore(Arr.getUnsafe(nodes, node).position, Arr.getUnsafe(nodes, start).position)) {
      start = node;
    }
  }
  return start;
};

const cycleFinding =
  (nodes: readonly Node[]) =>
  (cycle: Cycle): Finding => {
    const start = startOf(nodes, cycle);
    const idOf = (node: number): string => quote(Arr.getUnsafe(nodes, node).id);
    const path = [idOf(start)];
    for (let next = cycle.next(start); ; next = cycle.next(next)) {
      path.push(idOf(next));
      if (next === start) {
        break;
      }
    }
    return {
      at: Arr.getUnsafe(nodes, start).position,
      message: `cyclic dependencies in "needs" job configurations are detected. detected cycle is ${Arr.join(path, " -> ")}`,
    };
  };

const checkMissing =
  (ids: Readonly<Record<string, number>>): Check<Node> =>
  (node) =>
    pipe(
      node.needs,
      Arr.filter((dep) => !Rec.has(ids, dep)),
      Arr.map((dep) => ({
        at: node.position,
        message: `job ${quote(node.id)} needs job ${quote(dep)} which does not exist in this workflow`,
      })),
    );

const checkCycle = (
  nodes: readonly Node[],
  ids: Readonly<Record<string, number>>,
): readonly Finding[] => {
  const graph = pipe(
    nodes,
    Arr.map(({ needs }) =>
      pipe(
        needs,
        Arr.map((dep) => Rec.get(ids, dep)),
        Arr.getSomes,
      ),
    ),
  );
  const order = pipe(
    Arr.sort(Rec.keys(ids), Order.String),
    Arr.map((id) => Rec.get(ids, id)),
    Arr.getSomes,
  );
  const found = cycleFinding(nodes);
  return pipe(findCycle(graph)(order), Option.map(found), Option.toArray);
};

const checkGraph = (nodes: readonly Node[]): readonly Finding[] => {
  const ids = Rec.fromEntries(
    pipe(
      nodes,
      Arr.map(({ id }, index) => [id, index] as const),
    ),
  );
  const missing = pipe(nodes, Arr.flatMap(checkMissing(ids)));
  return Arr.match(missing, {
    onEmpty: () => checkCycle(nodes, ids),
    onNonEmpty: Fn.identity<readonly Finding[]>,
  });
};

/** @hime5 fu4-actionlint-rules.job-rules.job-needs-rule */
export const jobNeeds: Rule = findingRule({
  description: "Reports duplicated, missing and cyclic job dependencies in needs",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-job-deps",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    workflowPost: ({ jobs = {} }): readonly Finding[] => {
      const found = Rec.values(jobs);
      const nodes = nodesOf(found);
      return [
        ...pipe(found, Arr.flatMap(checkNeeds)),
        ...checkDuplicates(nodes),
        ...checkGraph(nodes),
      ];
    },
  }),
});
