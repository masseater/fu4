import { ACCESS } from "@r_masseater/fu4-zizmor-documents/dependabot";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, AuditContext, Drafts } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  atPath,
  confidence,
  finding,
  persona,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import { patternMatches, targetRef, targetText, usesRef } from "#/uses/index.ts";
import type { RepoRef } from "#/uses/index.ts";
import { isRepositoryBody, repoLocation } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.forbidden-uses-meta */
const meta = { ident: "forbidden-uses", desc: "forbidden action or repository used" } as const;

/** @hime5 fu4-zizmor-audits.rules.list */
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

/** @hime5 fu4-zizmor-audits.rules.forbidden-uses-audit */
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
