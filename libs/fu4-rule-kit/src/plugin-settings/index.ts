import { defineRule } from "@r_masseater/fu4";
import { Option, Record as Rec, Result, Schema, pipe } from "effect";

import type { Plugin, Rule, RuleContext } from "#/engine/index.ts";

type Settings = RuleContext["settings"];

type Decoded<Value> = Result.Result<Value, string>;

/** @hime5 fu4-rule-kit.plugin-settings.strict */
const STRICT = { onExcessProperty: "error" } as const;

/** @hime5 fu4-rule-kit.plugin-settings.no-keys */
export const NoKeys = Schema.Record(
  Schema.String,
  Schema.Never.annotate({ message: "Expected no excess property" }),
);

export const strictly = <Value>(
  schema: Schema.Decoder<Value>,
): ((input: unknown) => Decoded<Value>) => {
  const decode = Schema.decodeUnknownResult(schema, STRICT);
  return (input) =>
    pipe(
      decode(input),
      Result.mapError((issue) => issue.message),
    );
};

export const settingsReader =
  <Raw>(plugin: string, schema: Schema.Decoder<Raw>) =>
  <Value>(finish: (raw: Raw) => Decoded<Value>): ((settings: Settings) => Decoded<Value>) => {
    const decode = strictly(schema);
    const read = new WeakMap<Settings, Decoded<Value>>();
    return (settings) =>
      read.getOrInsertComputed(settings, () =>
        pipe(
          Rec.get(settings, plugin),
          Option.getOrElse(() => ({})),
          decode,
          Result.flatMap(finish),
          Result.mapError((reason) => `invalid ${plugin} settings: ${reason}`),
        ),
      );
  };

export const settingsFrom =
  <Value>(read: (settings: Settings) => Decoded<Value>) =>
  (context: RuleContext): Value =>
    Result.getOrThrowWith(read(context.settings), (reason) => new Error(reason));

const noKeys = strictly(NoKeys);

const refuseOptions = ({ options }: RuleContext): void => {
  Result.getOrThrowWith(noKeys(options), (reason) => new Error(`invalid rule options: ${reason}`));
};

const needsOf =
  (read: (settings: Settings) => Decoded<unknown>, { needs = Option.none }: Rule) =>
  (settings: Settings): Option.Option<string> =>
    Result.match(read(settings), { onFailure: Option.some, onSuccess: () => needs(settings) });

export const strictRules =
  (read: (settings: Settings) => Decoded<unknown>) =>
  (rules: Plugin["rules"]): Plugin["rules"] =>
    pipe(
      rules,
      Rec.map((rule) =>
        defineRule({
          ...rule,
          needs: needsOf(read, rule),
          check: (context) => {
            refuseOptions(context);
            return rule.check(context);
          },
        }),
      ),
    );
