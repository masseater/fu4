import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { errorOn } from "#/syntax/index.ts";
import type { Expr, ExprError } from "#/syntax/index.ts";

import { ROOTS, childOf, elementsOf, isLeaf } from "./input-tree.ts";
import type { InputNode } from "./input-tree.ts";

/** @hime5 fu4-expression-checker.checker.untrusted */
export interface Untrusted {
  readonly enter: (expr: Expr) => void;
  readonly leave: (expr: Expr) => void;
  readonly finish: () => readonly ExprError[];
}

/** @hime5 fu4-expression-checker.checker.walk */
interface Walk {
  readonly filtering: boolean;
  readonly cur: readonly InputNode[];
  readonly walked: Option.Option<Expr>;
}

/** @hime5 fu4-expression-checker.checker.stepped */
interface Stepped {
  readonly walk: Walk;
  readonly error: Option.Option<ExprError>;
}

/** @hime5 fu4-expression-checker.checker.advice */
const ADVICE =
  "see https://docs.github.com/en/actions/reference/security/secure-use#good-practices-for-mitigating-script-injection-attacks for more details";

/** @hime5 fu4-expression-checker.checker.safe-functions */
const SAFE = new Set(["contains", "startswith", "endswith"]);

/** @hime5 fu4-expression-checker.checker.depth-step */
const STEP = 1;

/** @hime5 fu4-expression-checker.checker.outside-safe-calls */
const OUTSIDE_SAFE_CALLS = 0;

/** @hime5 fu4-expression-checker.checker.only-input */
const ONLY_INPUT = 1;

/** @hime5 fu4-expression-checker.checker.idle-walk */
const IDLE: Walk = { filtering: false, cur: [], walked: Option.none() };

const isSafeCall = (expr: Expr): boolean =>
  expr.type === "call" && SAFE.has(Str.toLowerCase(expr.callee));

const messageOf = (inputs: readonly string[]): string => {
  if (inputs.length === ONLY_INPUT) {
    return `${quote(Arr.join(inputs, ""))} is potentially untrusted. avoid using it directly in inline scripts. instead, pass it through an environment variable. ${ADVICE}`;
  }
  return `object filter extracts potentially untrusted properties ${sortedQuotes(inputs)}. avoid using the value directly in inline scripts. instead, pass the value through an environment variable. ${ADVICE}`;
};

const ended = (walk: Walk): Option.Option<ExprError> => {
  const inputs = pipe(
    walk.cur,
    Arr.filter(isLeaf),
    Arr.map((node) => node.path),
  );
  return pipe(
    walk.walked,
    Option.filter(() => Arr.isReadonlyArrayNonEmpty(inputs)),
    Option.map((expr) => errorOn(expr)(messageOf(inputs))),
  );
};

const end = (walk: Walk): Stepped => ({ walk: IDLE, error: ended(walk) });

const moved = (walk: Walk): Stepped => ({ walk, error: Option.none() });

const onProp = (walk: Walk, name: string): Stepped =>
  moved({
    ...walk,
    cur: pipe(
      walk.cur,
      Arr.flatMap((node) => Option.toArray(childOf(name)(node))),
    ),
  });

const onIndex = (walk: Walk, index: Expr): Stepped => {
  if (index.type === "string") {
    return onProp(walk, index.value);
  }
  if (walk.filtering) {
    return moved({ ...walk, filtering: false });
  }
  return onProp(walk, "*");
};

const onVariable = (walk: Walk, name: string, expr: Expr): Stepped => {
  const { error } = end(walk);
  const started = Option.match(Rec.get(ROOTS, name), {
    onNone: () => IDLE,
    onSome: (root): Walk => ({ ...IDLE, walked: Option.some(expr), cur: [root] }),
  });
  return { walk: started, error };
};

const onFilter = (walk: Walk): Stepped =>
  moved({
    ...walk,
    filtering: true,
    cur: pipe(
      walk.cur,
      Arr.flatMap((node) => elementsOf(node)),
    ),
  });

const step = (walk: Walk, expr: Expr): Stepped => {
  const further: Walk = { ...walk, walked: Option.as(walk.walked, expr) };
  if (expr.type === "variable") {
    return onVariable(walk, expr.name, expr);
  }
  if (expr.type === "object-deref") {
    return onProp(further, expr.property);
  }
  if (expr.type === "index") {
    return onIndex(further, expr.index);
  }
  if (expr.type === "array-deref") {
    return onFilter(further);
  }
  return end(walk);
};

export const untrusted = (): Untrusted => {
  const errors: ExprError[] = [];
  let walk = IDLE;
  let safeCalls = OUTSIDE_SAFE_CALLS;
  const record = (stepped: Stepped): void => {
    ({ walk } = stepped);
    errors.push(...Option.toArray(stepped.error));
  };
  return {
    enter: (expr): void => {
      if (isSafeCall(expr)) {
        safeCalls += STEP;
      }
    },
    leave: (expr): void => {
      if (safeCalls === OUTSIDE_SAFE_CALLS) {
        record(step(walk, expr));
      } else if (isSafeCall(expr)) {
        safeCalls -= STEP;
      }
    },
    finish: (): readonly ExprError[] => {
      record(end(walk));
      return errors;
    },
  };
};
