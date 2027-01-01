import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, pipe } from "effect";

import { BASH_NODE, commandNameOf, commandWrites } from "#/nodes/index.ts";

import type { Analysis, Callee, Execute } from "./analysis.ts";
import { STATUS, functionKey, joinAll, scopeOf, setAll, setStatus, statusOf } from "./scope.ts";
import type { Change, Scope, Status } from "./scope.ts";

const restore = (before: Scope, locals: ReadonlySet<string>, after: Scope): Scope => {
  const statuses = new Map(after.statuses);
  for (const local of locals) {
    const previous = Option.fromNullishOr(before.statuses.get(local));
    if (Option.isSome(previous)) {
      statuses.set(local, previous.value);
    } else {
      statuses.delete(local);
    }
  }
  return { statuses };
};

const callFunction = (
  analysis: Analysis,
  flow: Option.Option<Scope>,
  callee: Callee,
): Option.Option<Scope> => {
  const { name, body } = callee;
  analysis.enter(callee);
  const last = analysis.exec(flow, body);
  const { locals, returned } = analysis.leave(name);
  return pipe(
    joinAll([last, ...returned]),
    Option.map((scope) => restore(scopeOf(flow), locals, scope)),
  );
};

const call = (analysis: Analysis, flow: Option.Option<Scope>, name: string): Option.Option<Scope> =>
  pipe(
    analysis.bodyOf(name),
    Option.filter(() => !analysis.isCalling(name)),
    Option.match({
      onNone: () => flow,
      onSome: (body) => {
        const called = callFunction(analysis, flow, { name, body });
        if (Option.exists(flow, (scope) => statusOf(functionKey(name))(scope) === STATUS.clean)) {
          return called;
        }
        return joinAll([flow, called]);
      },
    }),
  );

const isAssignmentOnly = (node: SyntaxNode): boolean =>
  pipe(
    fieldOf("name")(node),
    Option.exists((name) =>
      pipe(
        name.children,
        Arr.some((child) => child.isMissing),
      ),
    ),
  );

const writeStatus = (integer: boolean): Status => {
  if (integer) {
    return STATUS.clean;
  }
  return STATUS.dirty;
};

/** @hime5 fu4-bash-checks.flow.leaving-commands */
const LEAVING = new Set(["exit", "return"]);

const command: Execute = (analysis, flow, node) => {
  if (isAssignmentOnly(node)) {
    return analysis.block(
      flow,
      pipe(
        node.namedChildren,
        Arr.filter((child) => child.type === BASH_NODE.variableAssignment),
      ),
    );
  }
  analysis.scan(flow, node);
  const name = Option.getOrElse(commandNameOf(node), () => "");
  if (name === "return") {
    analysis.addReturn(flow);
  }
  if (LEAVING.has(name)) {
    return Option.none();
  }
  const changes = pipe(
    commandWrites(node),
    Arr.map((write): Change => ({ name: write.name, status: writeStatus(write.integer) })),
  );
  return call(analysis, setAll(changes)(flow), name);
};

const defineFunction: Execute = (analysis, flow, node) => {
  const name = pipe(
    fieldOf("name")(node),
    Option.map((found) => found.text),
    Option.getOrElse(() => ""),
  );
  for (const body of Option.toArray(fieldOf("body")(node))) {
    analysis.define(name, body);
  }
  return setStatus({ name: functionKey(name), status: STATUS.clean })(flow);
};

export const callUncalled = (analysis: Analysis, flow: Option.Option<Scope>): void => {
  for (const callee of analysis.uncalled()) {
    callFunction(analysis, flow, callee);
  }
};

/** @hime5 fu4-bash-checks.flow.call-handlers */
export const CALL_HANDLERS: ReadonlyMap<string, Execute> = new Map<string, Execute>([
  [BASH_NODE.command, command],
  [BASH_NODE.functionDefinition, defineFunction],
]);
