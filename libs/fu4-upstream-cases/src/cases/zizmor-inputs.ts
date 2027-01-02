import { baseName, parent } from "@r_masseater/quinvaro";
import { Option, Schema, String as Str, pipe } from "effect";
import { parse } from "yaml";

export const isAuditable = (path: string): boolean => {
  const base = baseName(path);
  return (
    Str.endsWith(".github/workflows")(parent(path)) ||
    base === "action.yml" ||
    base === "action.yaml" ||
    base === ".pre-commit-config.yaml" ||
    ((base === "dependabot.yml" || base === "dependabot.yaml") &&
      Str.endsWith(".github")(parent(path)))
  );
};

export const placeOf = (path: string): string => {
  const base = baseName(path);
  if (Str.endsWith(".github/workflows")(parent(path))) {
    return `.github/workflows/${base}`;
  }
  if (base === "action.yml" || base === "action.yaml") {
    return path;
  }
  if (base === "dependabot.yml" || base === "dependabot.yaml") {
    return `.github/${base}`;
  }
  if (Str.startsWith(".pre-commit-")(base)) {
    return base;
  }
  return `.github/workflows/${base}`;
};

/** @hime5 fu4-upstream-cases.cases.rules-file */
const RulesFile = Schema.Struct({ rules: Schema.optional(Schema.Unknown) });

export const rulesIn = (config: Option.Option<string>): Option.Option<unknown> =>
  pipe(
    config,
    Option.map(parse),
    Option.flatMap(Schema.decodeUnknownOption(RulesFile)),
    Option.flatMapNullishOr(({ rules }) => rules),
  );
