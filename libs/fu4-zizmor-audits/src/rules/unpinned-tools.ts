import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { configurable, field, usageOf } from "#/coordinates/index.ts";
import type { ControlOrigin, Usage } from "#/coordinates/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { FindingDraft, Severity } from "#/findings/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.unpinned-tools-meta */
const meta = {
  ident: "unpinned-tools",
  desc: "action installs an unpinned external tool",
} as const;

const USES = withKeys("uses");

/** @hime5 fu4-zizmor-audits.rules.coordinates */
const COORDINATES = [
  ...Arr.map(["aquasecurity/setup-trivy", "1password/load-secrets-action"], (pattern) =>
    configurable(pattern)(field("opt-in")("version")({ type: "exact", items: ["latest"] })(true)),
  ),
  configurable("extractions/setup-just")(
    field("opt-in")("just-version")({ type: "exact", items: ["*"] })(true),
  ),
  configurable("extractions/setup-crate")(
    field("opt-in")("version")({ type: "exact", items: ["*"] })(true),
  ),
  configurable("hashicorp/setup-terraform")(
    field("opt-in")("terraform_version")({ type: "exact", items: ["latest"] })(true),
  ),
  configurable("tailscale/github-action")(
    field("opt-in")("version")({ type: "exact", items: ["latest"] })(false),
  ),
];

const fieldOf = (
  origins: readonly ControlOrigin[],
  type: "default" | "input",
): Option.Option<string> =>
  Arr.findFirst(origins, (origin) => {
    if (origin.type === type) {
      return Option.some(origin.field);
    }
    return Option.none();
  });

const draftOf = (view: StepView, raw: string, usage: Usage): Option.Option<FindingDraft> => {
  const uses = withinText(raw)(withKeys("uses")(view.location));
  const viaInput =
    (level: Exclude<Severity, "informational" | "medium">, annotation: string) =>
    (name: string): FindingDraft =>
      pipe(
        finding(meta),
        confidence(level),
        severity(SEVERITY.medium),
        at(annotated("this action")(uses)),
        atPath(view.location, primary, withKeys("with", name), annotated(annotation)),
      );
  if (usage.type === "always") {
    return Option.none();
  }
  if (usage.type === "conditional") {
    return Option.map(
      fieldOf(usage.origins, "input"),
      viaInput(SEVERITY.low, "tool version may be unpinned"),
    );
  }
  return Option.match(fieldOf(usage.origins, "default"), {
    onSome: (name) => {
      const usesAt = withinText(raw);
      const omitted = annotated(`omitting \`${name}\` implicitly selects an unpinned tool version`);
      const located = atPath(view.location, primary, USES, usesAt, omitted);
      return Option.some(
        pipe(finding(meta), confidence(SEVERITY.high), severity(SEVERITY.medium), located),
      );
    },
    onNone: () =>
      Option.map(
        fieldOf(usage.origins, "input"),
        viaInput(SEVERITY.high, "selects an unpinned tool version"),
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
