import { displayEnv } from "@r_masseater/fu4-zizmor-documents/env";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { asBare, extracted } from "#/expressions/index.ts";
import { usesMatches } from "#/uses/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

const isCheckout = usesMatches("actions/checkout");

const isUpload = usesMatches("actions/upload-artifact");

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

export const persistsCredentials = ({ body }: StepView): boolean =>
  isRepositoryBody(body) &&
  isCheckout(body.uses) &&
  body.with.type === "literal" &&
  !pipe(
    Option.fromNullishOr(body.with.value.get("persist-credentials")),
    Option.map(displayEnv),
    Option.contains("false"),
  );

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
