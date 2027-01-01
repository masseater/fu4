import { githubFor } from "@r_masseater/fu4-github-client/repositories";
import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Option } from "effect";

import type { AnyAudit, OutsideContext } from "#/auditing/index.ts";
import type { ZizmorSettings } from "#/config/index.ts";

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
