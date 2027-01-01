import { COMMIT } from "@r_masseater/fu4-rule-kit/uses";
import { displayEnv } from "@r_masseater/fu4-zizmor-documents/common";
import type { RepositoryUses } from "@r_masseater/fu4-zizmor-documents/common";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { asBare, extracted } from "#/expressions/index.ts";
import type { Persona } from "#/findings/index.ts";
import { isAtLeast, parseVersion, usesMatches } from "#/uses/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.artipacked.v6 */
const V6 = Option.getOrThrow(parseVersion("v6"));

const isCheckout = usesMatches("actions/checkout");

const isUpload = usesMatches("actions/upload-artifact");

/** @hime5 fu4-zizmor-audits.artipacked.checkout */
export interface Checkout {
  readonly step: StepView;
  readonly persona: Persona;
  readonly modern: Option.Option<boolean>;
}

const isModern = ({ gitRef }: RepositoryUses): Option.Option<boolean> => {
  if (COMMIT.test(gitRef)) {
    return Option.none();
  }
  return Option.map(parseVersion(gitRef), isAtLeast(V6));
};

export const splitPatterns = (patterns: string): readonly string[] =>
  pipe(
    Str.split("\n")(patterns),
    Arr.map(Str.trim),
    Arr.filter((line) => Str.isNonEmpty(line) && !Str.startsWith("#")(line)),
  );

/** @hime5 fu4-zizmor-audits.artipacked.dots */
const DOTS = new Set([".", "./", "..", "../"]);

const isDangerousPath = (path: string): boolean => {
  if (DOTS.has(path)) {
    return true;
  }
  const expr = extracted(path);
  return expr.fenced && Str.includes("github.workspace")(asBare(expr));
};

const personaOf = (value: Option.Option<string>): Option.Option<Persona> => {
  if (Option.contains(value, "false")) {
    return Option.none();
  }
  if (Option.contains(value, "true")) {
    return Option.some("auditor");
  }
  if (Option.exists(value, (text) => extracted(text).fenced)) {
    return Option.some("pedantic");
  }
  return Option.some("regular");
};

export const checkoutOf = (view: StepView): readonly Checkout[] => {
  const { body } = view;
  if (!isRepositoryBody(body) || !isCheckout(body.uses) || body.with.type !== "literal") {
    return [];
  }
  const { uses } = body;
  const value = Option.map(
    Option.fromNullishOr(body.with.value.get("persist-credentials")),
    displayEnv,
  );
  return pipe(
    personaOf(value),
    Option.map((level): Checkout => ({ step: view, persona: level, modern: isModern(uses) })),
    Option.toArray,
  );
};

export const isVulnerableUpload = (view: StepView): boolean => {
  const { body } = view;
  if (!isRepositoryBody(body) || !isUpload(body.uses) || body.with.type !== "literal") {
    return false;
  }
  return Option.exists(
    Option.fromNullishOr(body.with.value.get("path")),
    (path) => path.type === "string" && pipe(splitPatterns(path.value), Arr.some(isDangerousPath)),
  );
};
