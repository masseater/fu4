import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Drafts } from "#/audit-workflows/audit.ts";
import type { RepositoryUses } from "#/audit-workflows/common-model.ts";
import { PERSONA } from "#/audit-workflows/finding-model.ts";
import type { FindingDraft } from "#/audit-workflows/finding-model.ts";
import {
  at,
  atPath,
  persona,
  confidence,
  finding,
  fixedBy,
  replaceValue,
  SEVERITY,
  severity,
} from "#/audit-workflows/finding.ts";
import { annotated, primary, withKeys } from "#/audit-workflows/location.ts";
import { isRepositoryBody } from "#/audit-workflows/step.ts";
import type { StepView } from "#/audit-workflows/step.ts";

/** @hime5 fu4-rules.obfuscation.meta */
export const meta = {
  ident: "obfuscation",
  desc: "obfuscated usage of GitHub Actions features",
} as const;

/** @hime5 fu4-rules.obfuscation-uses.parent */
const PARENT = "..";

/** @hime5 fu4-rules.obfuscation-uses.skipped */
const SKIPPED: ReadonlySet<string> = new Set(["", "."]);

const componentAnnotation = (component: string): readonly string[] => {
  if (component === ".") {
    return ["actions reference contains '.'"];
  }
  if (component === "..") {
    return ["actions reference contains '..'"];
  }
  if (Str.isEmpty(component)) {
    return ["actions reference contains empty component"];
  }
  return [];
};

const repoAnnotations = (subpath: Option.Option<string>): readonly string[] =>
  pipe(Option.toArray(subpath), Arr.flatMap(Str.split("/")), Arr.flatMap(componentAnnotation));

const normalizedPath = (components: readonly string[]): Option.Option<readonly string[]> => {
  const kept: string[] = [];
  for (const component of pipe(
    components,
    Arr.filter((each) => !SKIPPED.has(each)),
  )) {
    if (component !== PARENT) {
      kept.push(component);
    } else if (Option.isNone(Option.fromUndefinedOr(kept.pop()))) {
      return Option.none();
    }
  }
  return Option.some(kept);
};

const normalizedUses = ({ owner, repo, subpath, gitRef }: RepositoryUses): Option.Option<string> =>
  pipe(
    subpath,
    Option.map(Str.split("/")),
    Option.flatMap(normalizedPath),
    Option.map((path) => `${Arr.join([owner, repo, ...path], "/")}@${gitRef}`),
  );

const repoFindings = (view: StepView, target: RepositoryUses): Drafts => {
  const annotations = repoAnnotations(target.subpath);
  if (Arr.isReadonlyArrayEmpty(annotations)) {
    return [];
  }
  const uses = withKeys("uses")(primary(view.location));
  const locations = pipe(
    annotations,
    Arr.map((annotation) => annotated(annotation)(uses)),
  );
  const found = pipe(
    finding(meta),
    confidence(SEVERITY.high),
    severity(SEVERITY.low),
    at(...locations),
  );
  return [
    Option.match(normalizedUses(target), {
      onNone: () => found,
      onSome: (text) => fixedBy(replaceValue(uses.route, text))(found),
    }),
  ];
};

const opaqueWith = (view: StepView): FindingDraft =>
  pipe(
    finding(meta),
    confidence(SEVERITY.high),
    severity(SEVERITY.informational),
    persona(PERSONA.regular),
    atPath(view.location, withKeys("uses"), annotated("this action")),
    atPath(
      view.location,
      primary,
      withKeys("with"),
      annotated("use of an expression for `with:` prevents analysis"),
    ),
  );

export const step = (view: StepView): Drafts => {
  const { body } = view;
  if (!isRepositoryBody(body)) {
    return [];
  }
  const repo = repoFindings(view, body.uses);
  if (body.with.type !== "expr") {
    return repo;
  }
  return [...repo, opaqueWith(view)];
};
