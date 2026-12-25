import { Option } from "effect";

import type { AnyAudit, OutsideContext } from "#/audit-workflows/audit.ts";
import { githubFor } from "#/audit-workflows/github-client/index.ts";
import type { RuleContext } from "#/fu4.ts";

import type { ZizmorSettings } from "./settings.ts";

export const outsideContext = (
  { readsOtherFiles }: AnyAudit,
  { config, online }: ZizmorSettings,
  { parseScript, project }: RuleContext,
): OutsideContext => ({
  config,
  parseScript,
  project,
  github: Option.some(project).pipe(
    Option.filter(() => readsOtherFiles === true && online),
    Option.map(({ root }) => githubFor(root)),
  ),
});
