import { childrenOf } from "@r_masseater/fu4-expression-tree/contexts";
import { asBoolean, consteval } from "@r_masseater/fu4-expression-tree/evaluation";
import type { Spanned } from "@r_masseater/fu4-expression-tree/model";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { parsedFenced, supportsTemplates } from "#/expressions/index.ts";
import {
  SEVERITY,
  annotated,
  atRaw,
  confidence,
  finding,
  primary,
  rootLocation,
  severity,
  subfeatureLocation,
} from "#/findings/index.ts";
import { subfeatureOf } from "#/subfeature/index.ts";

/** @hime5 fu4-zizmor-audits.rules.unsound-ternary-meta */
const meta = { ident: "unsound-ternary", desc: "unsound pseudo-ternary expression" } as const;

const isConstant = (spanned: Spanned): boolean => Option.isSome(consteval(spanned.expr));

const isFalsy = (spanned: Spanned): boolean =>
  Option.exists(consteval(spanned.expr), (value) => !asBoolean(value));

const orOperands = (spanned: Spanned): readonly Spanned[] => {
  const { expr } = spanned;
  if (!isConstant(spanned) && expr.type === "binary" && expr.op === "or") {
    return [...orOperands(expr.lhs), ...orOperands(expr.rhs)];
  }
  return [spanned];
};

/** @hime5 fu4-zizmor-audits.rules.last */
const LAST = 1;

/** @hime5 fu4-zizmor-audits.rules.single */
const SINGLE = 1;

/** @hime5 fu4-zizmor-audits.rules.unsound-ternary-annotation */
const ANNOTATION = pipe(
  rootLocation(""),
  annotated("pseudo-ternary has falsy true value"),
  primary,
);

const falsyTrueValue = (operand: Spanned): readonly Spanned[] => {
  const { expr } = operand;
  if (expr.type === "binary" && expr.op === "and" && isFalsy(expr.rhs)) {
    return [expr.rhs];
  }
  return [];
};

const unsoundTrueValues = (spanned: Spanned): readonly Spanned[] => {
  if (isConstant(spanned)) {
    return [];
  }
  const operands = orOperands(spanned);
  if (operands.length > SINGLE) {
    const falsy = pipe(operands, Arr.dropRight(LAST), Arr.flatMap(falsyTrueValue));
    return [...falsy, ...pipe(operands, Arr.flatMap(unsoundTrueValues))];
  }
  return pipe(childrenOf(spanned.expr), Arr.flatMap(unsoundTrueValues));
};

/** @hime5 fu4-zizmor-audits.rules.unsound-ternary-audit */
export const unsoundTernary: Audit = {
  ...meta,
  raw: (input) => {
    if (!supportsTemplates(input)) {
      return [];
    }
    const locate = subfeatureLocation(input.document);
    return Arr.flatMap(parsedFenced(input), (span) =>
      Arr.map(unsoundTrueValues(span.parsed), (value) => {
        const at = subfeatureOf(span.start + value.origin.start)(value.origin.raw);
        return pipe(
          finding(meta),
          confidence(SEVERITY.high),
          severity(SEVERITY.low),
          atRaw(locate(ANNOTATION, at)),
        );
      }),
    );
  },
};
