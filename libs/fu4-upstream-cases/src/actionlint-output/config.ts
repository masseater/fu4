import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";
import { minimatch } from "minimatch";
import { parse } from "yaml";

/** @hime5 fu4-upstream-cases.actionlint-output.config */
export interface ActionlintConfig {
  readonly settings: Readonly<Record<string, unknown>>;
  readonly ignored: (file: string, message: string) => boolean;
}

const recordOf = (value: unknown): Readonly<Record<string, unknown>> => {
  if (Predicate.isObject(value) && !Arr.isArray(value)) {
    return value;
  }
  return {};
};

const ignoreOf = (rule: unknown): readonly string[] => {
  const { ignore } = recordOf(rule);
  if (!Arr.isArray(ignore)) {
    return [];
  }
  return pipe(ignore, Arr.filter(Predicate.isString));
};

const patternsFor =
  (paths: Readonly<Record<string, unknown>>) =>
  (file: string): readonly RegExp[] =>
    pipe(
      Rec.toEntries(paths),
      Arr.filter(([glob]) => minimatch(file, glob)),
      Arr.flatMap(([, rule]) => ignoreOf(rule)),
      Arr.map((source) => new RegExp(source, "u")),
    );

export const actionlintConfig = (text: Option.Option<string>): ActionlintConfig => {
  const raw = pipe(
    text,
    Option.map((found): unknown => parse(found)),
    Option.getOrUndefined,
    recordOf,
  );
  const settings = pipe(
    raw,
    Rec.filter((_value, name) => name === "config-variables"),
  );
  const patterns = patternsFor(recordOf(raw["paths"]));
  return {
    settings,
    ignored: (file, message) =>
      pipe(
        patterns(file),
        Arr.some((pattern) => pattern.test(message)),
      ),
  };
};
