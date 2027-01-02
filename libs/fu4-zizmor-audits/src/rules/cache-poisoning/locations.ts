import { Array as Arr, Option, pipe } from "effect";

import type { Drafts } from "#/auditing/index.ts";
import { annotated, finding, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import { FIELD_ORIGIN } from "#/rules/coordinates/index.ts";
import type { ControlOrigin, Usage } from "#/rules/coordinates/index.ts";
import type { StepView } from "#/views/index.ts";

import { cacheUsage } from "./control.ts";
import type { Scenario } from "./control.ts";

/** @hime5 fu4-zizmor-audits.cache-poisoning.meta */
export const meta = {
  ident: "cache-poisoning",
  desc: "runtime artifacts potentially vulnerable to a cache poisoning attack",
} as const;

const usesRefOrigin = (origins: readonly ControlOrigin[]): boolean =>
  pipe(
    origins,
    Arr.some((origin) => origin.type === "uses-ref"),
  );

const versionNote =
  (origins: readonly ControlOrigin[]) =>
  (uses: SymbolicLocation): SymbolicLocation => {
    if (usesRefOrigin(origins)) {
      return annotated("action version may enable caching")(uses);
    }
    return uses;
  };

const qualifierOf = (origins: readonly ControlOrigin[]): string => {
  if (usesRefOrigin(origins)) {
    return " for this action version";
  }
  return "";
};

const defaultField = (origin: ControlOrigin): readonly string[] => {
  if (origin.type === FIELD_ORIGIN.default) {
    return [`\`${origin.field}\``];
  }
  return [];
};

const isExplicit = (origin: ControlOrigin): boolean =>
  origin.type === FIELD_ORIGIN.input || origin.type === "with-expression";

const enabledNote = (origins: readonly ControlOrigin[]): Option.Option<string> => {
  const defaults = pipe(origins, Arr.flatMap(defaultField));
  if (Arr.isReadonlyArrayEmpty(defaults)) {
    return Option.liftPredicate(
      "enables caching by default",
      () => !pipe(origins, Arr.some(isExplicit)),
    );
  }
  const fields = pipe(defaults, Arr.join(" and "));
  return Option.some(`omitting ${fields} enables caching${qualifierOf(origins)}`);
};

const locationOf =
  (step: StepView) =>
  (usage: Usage): SymbolicLocation => {
    const uses = withKeys("uses")(step.location);
    if (usage.type === "always") {
      return annotated("always restores from cache")(uses);
    }
    const { origins } = usage;
    if (usage.type === "conditional") {
      return versionNote(origins)(uses);
    }
    return Option.match(enabledNote(origins), {
      onNone: () => uses,
      onSome: (text) => annotated(text)(uses),
    });
  };

export const cacheAware =
  (scenario: Scenario) =>
  (step: StepView): Drafts =>
    pipe(
      cacheUsage(step)(scenario),
      Option.map((usage) => finding(meta)(locationOf(step)(usage))),
      Option.toArray,
    );
