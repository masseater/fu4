import { SHELL } from "@r_masseater/fu4-rule-kit/commands";
import { SCRIPT_LANGUAGE } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  keyOnly,
  persona,
  primary,
  severity,
  tip,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import { normalizeShell } from "#/scripts/index.ts";
import { usesMatches } from "#/uses/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.misfeature-meta */
const meta = { ident: "misfeature", desc: "usage of GitHub Actions misfeatures" } as const;

/** @hime5 fu4-zizmor-audits.rules.well-known-shells */
const WELL_KNOWN = new Set<string>([
  SHELL.bash,
  SHELL.pwsh,
  SHELL.python,
  SHELL.sh,
  SCRIPT_LANGUAGE.powershell,
]);

/** @hime5 fu4-zizmor-audits.rules.cmd-shells */
const CMD = new Set<string>([SHELL.cmd, "cmd.exe"]);

const isSetupPython = usesMatches("actions/setup-python");

const uses = (view: StepView): Drafts => {
  const { body } = view;
  if (
    !isRepositoryBody(body) ||
    body.with.type !== "literal" ||
    !isSetupPython(body.uses) ||
    !body.with.value.has("pip-install")
  ) {
    return [];
  }
  return [
    pipe(
      finding(meta),
      atPath(view.location, withKeys("uses"), withinText(body.uses.raw), annotated("this action")),
      atPath(
        view.location,
        primary,
        withKeys("with", "pip-install"),
        annotated("installs packages in a brittle manner"),
      ),
      tip("always use a virtual environment to manage Python packages"),
      severity(SEVERITY.low),
      confidence(SEVERITY.high),
    ),
  ];
};

const run = (view: StepView): Drafts =>
  pipe(
    view.shell(),
    Option.toArray,
    Arr.flatMap(([raw, location]) => {
      const shell = normalizeShell(raw);
      if (WELL_KNOWN.has(shell)) {
        return [];
      }
      if (CMD.has(shell)) {
        return [
          pipe(
            finding(meta),
            confidence(SEVERITY.high),
            severity(SEVERITY.low),
            at(annotated("Windows CMD shell limits analysis")(view.locationWithGrip)),
            at(primary(location)),
            tip("use 'shell: pwsh' or 'shell: bash' for improved analysis"),
          ),
        ];
      }
      return [
        pipe(
          finding(meta),
          confidence(SEVERITY.high),
          severity(SEVERITY.low),
          persona(PERSONA.auditor),
          atPath(view.location, withKeys("run"), keyOnly, annotated("uses a non-well-known shell")),
          at(primary(location)),
          tip("use a shell that's well-known to GitHub Actions, like 'bash' or 'pwsh'"),
        ),
      ];
    }),
  );

const step = (view: StepView): Drafts => {
  if (view.body.type === "run") {
    return run(view);
  }
  return uses(view);
};

/** @hime5 fu4-zizmor-audits.rules.misfeature-audit */
export const misfeature: Audit = { ...meta, step, compositeStep: step };
