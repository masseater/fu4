import { Array as Arr, Option, pipe } from "effect";

import type { Audit, AuditContext, Drafts } from "#/audit-workflows/audit.ts";
import { ACCESS } from "#/audit-workflows/config-model.ts";
import { PERSONA, SEVERITY } from "#/audit-workflows/finding-model.ts";
import { atPath, confidence, finding, persona, severity } from "#/audit-workflows/finding.ts";
import { annotated, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import { repoLocation } from "#/audit-workflows/pre-commit.ts";
import { isRepositoryBody } from "#/audit-workflows/step.ts";
import type { StepView } from "#/audit-workflows/step.ts";
import { patternMatches, targetRef, targetText, usesRef } from "#/audit-workflows/uses.ts";
import type { RepoRef } from "#/audit-workflows/uses.ts";

/** @hime5 fu4-rules.forbidden-uses.meta */
const meta = { ident: "forbidden-uses", desc: "forbidden action or repository used" } as const;

/** @hime5 fu4-rules.forbidden-uses.list */
const LIST =
  'settings: { zizmor: { rules: { "forbidden-uses": { config: { deny: ["<owner>/<repository>"] } } } } }';

const needs: NonNullable<Audit["needs"]> = ({ config: { forbiddenUses: list } }) =>
  Option.liftPredicate(
    LIST,
    () =>
      !Option.exists(
        list,
        ({ type, patterns }) => type === ACCESS.allow || Arr.isReadonlyArrayNonEmpty(patterns),
      ),
  );

const denied = (context: AuditContext, ref: RepoRef): Option.Option<boolean> =>
  pipe(
    context.config.forbiddenUses,
    Option.map((config) => {
      const matched = pipe(
        config.patterns,
        Arr.some((pattern) => patternMatches(pattern)(ref)),
      );
      if (config.type === ACCESS.allow) {
        return !matched;
      }
      return matched;
    }),
  );

const step = (view: StepView, context: AuditContext): Drafts => {
  const { body } = view;
  if (!isRepositoryBody(body) || !Option.contains(denied(context, usesRef(body.uses)), true)) {
    return [];
  }
  return [
    pipe(
      finding(meta),
      confidence(SEVERITY.high),
      severity(SEVERITY.high),
      persona(PERSONA.regular),
      atPath(
        view.location,
        primary,
        withKeys("uses"),
        withinText(body.uses.raw),
        annotated("use of this action is forbidden"),
      ),
    ),
  ];
};

/** @hime5 fu4-rules.forbidden-uses.audit */
export const forbiddenUses: Audit = {
  ...meta,
  needs,
  step,
  compositeStep: step,
  preCommitRepo: (repo, context) => {
    const { model } = repo;
    if (
      model.type !== "remote" ||
      !Option.contains(denied(context, targetRef(model.target)(model.rev)), true)
    ) {
      return [];
    }
    const text = targetText(model.target);
    return [
      pipe(
        finding(meta),
        confidence(SEVERITY.high),
        severity(SEVERITY.high),
        persona(PERSONA.regular),
        atPath(
          repoLocation(repo),
          withKeys("repo"),
          withinText(text),
          annotated("use of this repository is forbidden"),
          primary,
        ),
      ),
    ];
  },
};
