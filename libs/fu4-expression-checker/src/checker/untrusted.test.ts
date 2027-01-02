import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Option, Order, Result, String as Str, pipe } from "effect";
import { boolean, constantFrom, record } from "fast-check";

import { parse } from "#/syntax/index.ts";

import { check } from "./index.ts";

/** @hime5 fu4-expression-checker.test.untrusted.runs */
const RUNS = 500;

/** @hime5 fu4-expression-checker.test.untrusted.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-expression-checker.test.untrusted.last-segment */
const LAST_SEGMENT = 1;

/** @hime5 fu4-expression-checker.test.untrusted.only-path */
const ONLY_PATH = 1;

/** @hime5 fu4-expression-checker.test.untrusted.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-expression-checker.test.untrusted.reported */
const REPORTED = "reported";

/** @hime5 fu4-expression-checker.test.untrusted.leaves */
const LEAVES: readonly string[] = [
  "event.issue.title",
  "event.issue.body",
  "event.pull_request.title",
  "event.pull_request.body",
  "event.pull_request.head.ref",
  "event.pull_request.head.label",
  "event.pull_request.head.repo.default_branch",
  "event.comment.body",
  "event.review.body",
  "event.review_comment.body",
  "event.pages.*.page_name",
  "event.commits.*.message",
  "event.commits.*.author.email",
  "event.commits.*.author.name",
  "event.head_commit.message",
  "event.head_commit.author.email",
  "event.head_commit.author.name",
  "event.discussion.title",
  "event.discussion.body",
  "head_ref",
];

/** @hime5 fu4-expression-checker.test.untrusted.trusted */
const TRUSTED: readonly string[] = [
  "sha",
  "event.issue.number",
  "event.pull_request.head",
  "event.commits.*.author",
  "event.commits.*.id",
];

/** @hime5 fu4-expression-checker.test.untrusted.access */
interface Access {
  readonly path: string;
  readonly names: "dots" | "brackets";
  readonly items: ".*" | "[0]";
  readonly filters: boolean;
  readonly around: "nothing" | "contains" | "format" | "not";
}

const dotted = (name: string): string => `.${name}`;

const bracketed = (name: string): string => `['${name}']`;

const stepsOf = ({ path, names, items }: Access): readonly string[] => {
  const before = { dots: dotted, brackets: bracketed }[names];
  const after = { ".*": dotted, "[0]": before }[items];
  const [start, ...rest] = Str.split(".*.")(path);
  const first = pipe(Str.split(".")(start), Arr.map(before));
  const later = pipe(
    rest,
    Arr.flatMap((part) => [items, ...pipe(Str.split(".")(part), Arr.map(after))]),
  );
  return [...first, ...later];
};

const written = (access: Access): string => {
  const steps = stepsOf(access);
  if (access.filters) {
    return `github${Arr.join(Arr.dropRight(steps, LAST_SEGMENT), "")}.*`;
  }
  return `github${Arr.join(steps, "")}`;
};

const surrounded = (access: Access): string => {
  const sources: Readonly<Record<Access["around"], string>> = {
    nothing: written(access),
    contains: `contains(${written(access)}, 'x')`,
    format: `format('{0}', ${written(access)})`,
    not: `!${written(access)}`,
  };
  return sources[access.around];
};

const parentOf = (path: string): string =>
  pipe(Str.split(".")(path), Arr.dropRight(LAST_SEGMENT), Arr.join("."));

const isReached =
  ({ path, filters }: Access) =>
  (leaf: string): boolean => {
    if (filters) {
      return parentOf(leaf) === parentOf(path);
    }
    return leaf === path;
  };

const reportOf = (access: Access): readonly string[] => {
  const reached = pipe(LEAVES, Arr.filter(isReached(access)));
  const quoted = pipe(
    Arr.sort(reached, Order.String),
    Arr.map((leaf) => `"github.${leaf}"`),
  );
  if (access.around === "contains" || Arr.isReadonlyArrayEmpty(quoted)) {
    return [];
  }
  if (quoted.length === ONLY_PATH) {
    return [`${Arr.join(quoted, "")} is potentially untrusted`];
  }
  return [`object filter extracts potentially untrusted properties ${Arr.join(quoted, ", ")}`];
};

const checkedScript = (source: string): ReturnType<ReturnType<typeof check>> =>
  pipe(
    parse(`${source} }}`).result,
    Result.getOrThrow,
    check({
      key: Option.some("jobs.<job_id>.steps.run"),
      untrusted: true,
      configVars: Option.none(),
      types: {
        matrix: Option.none(),
        steps: Option.none(),
        needs: Option.none(),
        jobs: Option.none(),
        secrets: Option.none(),
        inputs: Option.none(),
        dispatchInputs: Option.none(),
      },
    }),
  );

oracleProperty<Access, readonly Observation[]>({
  id: "fu4-rules.expression.untrusted",
  owns: ["src/checker/untrusted.ts#untrusted"],
  law: {
    statement:
      "An expression in a script that reads a value anyone can write is reported once with the name of that value, however its properties and items are written. A filter at its end is reported with every such value that it extracts. A function that only tests a text makes it safe.",
    authority:
      "https://docs.github.com/en/actions/reference/security/secure-use#good-practices-for-mitigating-script-injection-attacks and BuiltinUntrustedInputs of actionlint",
    limits: "One access of the github context, without a property in brackets after a filter.",
  },
  histories: {
    arbitrary: record({
      path: constantFrom(...LEAVES, ...TRUSTED),
      names: constantFrom<Access["names"][]>("dots", "brackets"),
      items: constantFrom<Access["items"][]>(".*", "[0]"),
      filters: boolean(),
      around: constantFrom<Access["around"][]>("nothing", "contains", "format", "not"),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (access) => [{ checkpoint: REPORTED, value: reportOf(access) }],
  driver: (access, observe) => {
    const { errors } = checkedScript(surrounded(access));
    observe(
      REPORTED,
      pipe(
        errors,
        Arr.map(({ message }) => Str.replace(/\. avoid using .*$/u, "")(message)),
      ),
    );
  },
  check: (_access, observations, expected) =>
    differs(REPORTED, "untrusted inputs", observations, expected) ?? pass,
});
