import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, pipe } from "effect";

import { BASH_NODE } from "#/nodes/index.ts";

import { scopeOf } from "./scope.ts";
import type { Scope } from "./scope.ts";
import { isCleanRead } from "./values.ts";

/** @hime5 fu4-bash-checks.flow.callee */
export interface Callee {
  readonly name: string;
  readonly body: SyntaxNode;
}

/** @hime5 fu4-bash-checks.flow.frame */
interface Frame {
  readonly locals: Set<string>;
  readonly returned: Option.Option<Scope>[];
}

const makeFrame = (): Frame => ({ locals: new Set(), returned: [] });

/** @hime5 fu4-bash-checks.flow.analysis */
export interface Analysis {
  readonly exec: (flow: Option.Option<Scope>, node: SyntaxNode) => Option.Option<Scope>;
  readonly block: (
    flow: Option.Option<Scope>,
    statements: readonly SyntaxNode[],
  ) => Option.Option<Scope>;
  readonly scan: (flow: Option.Option<Scope>, node: SyntaxNode) => void;
  readonly define: (name: string, body: SyntaxNode) => void;
  readonly bodyOf: (name: string) => Option.Option<SyntaxNode>;
  readonly isCalling: (name: string) => boolean;
  readonly enter: (callee: Callee) => void;
  readonly leave: (name: string) => Frame;
  readonly addReturn: (flow: Option.Option<Scope>) => void;
  readonly uncalled: () => Iterable<Callee>;
  readonly addLocal: (name: string) => void;
  readonly inFunction: () => boolean;
  readonly cleanReads: () => ReadonlySet<number>;
}

/** @hime5 fu4-bash-checks.flow.execute */
export type Execute = (
  analysis: Analysis,
  flow: Option.Option<Scope>,
  node: SyntaxNode,
) => Option.Option<Scope>;

/** @hime5 fu4-bash-checks.flow.step */
export type Step = (flow: Option.Option<Scope>) => Option.Option<Scope>;

/** @hime5 fu4-bash-checks.flow.expansion-nodes */
const EXPANSIONS = new Set<string>([BASH_NODE.simpleExpansion, BASH_NODE.expansion]);

/** @hime5 fu4-bash-checks.flow.subshell-nodes */
const SUBSHELLS = new Set<string>([BASH_NODE.commandSubstitution, BASH_NODE.processSubstitution]);

type Calls = Pick<
  Analysis,
  | "define"
  | "bodyOf"
  | "isCalling"
  | "enter"
  | "leave"
  | "addLocal"
  | "addReturn"
  | "uncalled"
  | "inFunction"
>;

const callsOf = (): Calls => {
  const functions = new Map<string, SyntaxNode>();
  const calling = new Set<string>();
  const defined: Callee[] = [];
  const called = new Set<SyntaxNode>();
  const frames: Frame[] = [];
  return {
    define: (name, body): void => {
      functions.set(name, body);
      defined.push({ name, body });
    },
    bodyOf: (name) => Option.fromNullishOr(functions.get(name)),
    isCalling: (name) => calling.has(name),
    enter: ({ name, body }): void => {
      called.add(body);
      calling.add(name);
      frames.push(makeFrame());
    },
    leave: (name): Frame => {
      calling.delete(name);
      return frames.pop() ?? makeFrame();
    },
    addLocal: (name): void => {
      for (const frame of Option.toArray(Arr.last(frames))) {
        frame.locals.add(name);
      }
    },
    addReturn: (flow): void => {
      for (const frame of Option.toArray(Arr.last(frames))) {
        frame.returned.push(flow);
      }
    },
    *uncalled(): Iterable<Callee> {
      for (const callee of defined) {
        if (!called.has(callee.body)) {
          yield callee;
        }
      }
    },
    inFunction: () => Arr.isArrayNonEmpty(frames),
  };
};

/** @hime5 fu4-bash-checks.flow.reads */
interface Reads {
  readonly record: (node: SyntaxNode, clean: boolean) => void;
  readonly cleanReads: () => ReadonlySet<number>;
}

const readsOf = (): Reads => {
  const reads = new Map<number, boolean>();
  return {
    record: (node, clean): void => {
      reads.set(node.id, (reads.get(node.id) ?? true) && clean);
    },
    cleanReads: () =>
      new Set(
        pipe(
          Arr.fromIterable(reads),
          Arr.filter(([, clean]) => clean),
          Arr.map(([id]) => id),
        ),
      ),
  };
};

const scanWith =
  (analysis: Analysis, reads: Reads, scope: Scope) =>
  (node: SyntaxNode): void => {
    if (SUBSHELLS.has(node.type)) {
      analysis.block(Option.some(scope), node.namedChildren);
      return;
    }
    if (EXPANSIONS.has(node.type)) {
      reads.record(node, isCleanRead(scope)(node));
    }
    for (const child of node.namedChildren) {
      scanWith(analysis, reads, scope)(child);
    }
  };

export const makeAnalysis = (execute: Execute): Analysis => {
  const reads = readsOf();
  const analysis: Analysis = {
    ...callsOf(),
    exec: (flow, node) => execute(analysis, flow, node),
    block: (flow, statements) => {
      let current = flow;
      for (const statement of statements) {
        current = execute(analysis, current, statement);
      }
      return current;
    },
    scan: (flow, node) => {
      scanWith(analysis, reads, scopeOf(flow))(node);
    },
    cleanReads: reads.cleanReads,
  };
  return analysis;
};
