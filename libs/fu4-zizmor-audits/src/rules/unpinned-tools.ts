import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { annotated, finding, withKeys, withinText } from "#/findings/index.ts";
import type { FindingDraft } from "#/findings/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

import { FIELD_ORIGIN, TOGGLE, configurable, field, usageOf } from "./coordinates/index.ts";
import type { ControlOrigin, FieldOrigin, Usage } from "./coordinates/index.ts";

/** @hime5 fu4-zizmor-audits.rules.unpinned-tools-meta */
const meta = {
  ident: "unpinned-tools",
  desc: "action installs an unpinned external tool",
} as const;

/** @hime5 fu4-zizmor-audits.rules.coordinates */
const COORDINATES = [
  ...Arr.map(["aquasecurity/setup-trivy", "1password/load-secrets-action"], (pattern) =>
    configurable(pattern)(
      field(TOGGLE.optIn)("version")({ type: "exact", items: ["latest"] })(true),
    ),
  ),
  configurable("extractions/setup-just")(
    field(TOGGLE.optIn)("just-version")({ type: "exact", items: ["*"] })(true),
  ),
  configurable("extractions/setup-crate")(
    field(TOGGLE.optIn)("version")({ type: "exact", items: ["*"] })(true),
  ),
  configurable("hashicorp/setup-terraform")(
    field(TOGGLE.optIn)("terraform_version")({ type: "exact", items: ["latest"] })(true),
  ),
  configurable("tailscale/github-action")(
    field(TOGGLE.optIn)("version")({ type: "exact", items: ["latest"] })(false),
  ),
];

const fieldOf = (origins: readonly ControlOrigin[], type: FieldOrigin): Option.Option<string> =>
  Arr.findFirst(origins, (origin) => {
    if (origin.type === type) {
      return Option.some(origin.field);
    }
    return Option.none();
  });

const draftOf = (view: StepView, raw: string, usage: Usage): Option.Option<FindingDraft> => {
  const viaInput =
    (annotation: string) =>
    (name: string): FindingDraft =>
      finding(meta)(pipe(view.location, withKeys("with", name), annotated(annotation)));
  if (usage.type === "always") {
    return Option.none();
  }
  if (usage.type === "conditional") {
    return Option.map(
      fieldOf(usage.origins, FIELD_ORIGIN.input),
      viaInput("tool version may be unpinned"),
    );
  }
  return Option.match(fieldOf(usage.origins, FIELD_ORIGIN.default), {
    onSome: (name) => {
      const omitted = annotated(`omitting \`${name}\` implicitly selects an unpinned tool version`);
      const located = pipe(view.location, withKeys("uses"), withinText(raw), omitted);
      return Option.some(finding(meta)(located));
    },
    onNone: () =>
      Option.map(
        fieldOf(usage.origins, FIELD_ORIGIN.input),
        viaInput("selects an unpinned tool version"),
      ),
  });
};

const step = (view: StepView): Drafts => {
  const { body } = view;
  if (!isRepositoryBody(body)) {
    return [];
  }
  const { raw } = body.uses;
  return pipe(
    Arr.findFirst(COORDINATES, (coordinate) => usageOf(coordinate)(view)),
    Option.flatMap((usage) => draftOf(view, raw, usage)),
    Option.toArray,
  );
};

/** @hime5 fu4-zizmor-audits.rules.unpinned-tools-audit */
export const unpinnedTools: Audit = { ...meta, step, compositeStep: step };
