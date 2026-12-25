import type { mergeOutcomes } from "@r_masseater/vpa";
import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Effect, pipe } from "effect";

import type { Diagnostic, Rule } from "#/config/index.ts";
import type { Fu4Error } from "#/errors.ts";
import type { ReadFile } from "#/native-findings.ts";
import { native } from "#/native/index.ts";
import { projectsOf, scriptParser, yamlParser } from "#/project.ts";
import { runFile } from "#/run-rules/index.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ActiveRule<Given> = Omit<
  Effect.Success<ReturnType<ReturnType<typeof defineLinter>["resolve"]>>[number],
  "rule"
> &
  Readonly<{ rule: Given }>;

/**
 * @hime5 fu4.typescript-findings.input
 * @stability experimental
 */
export interface TypeScriptInput {
  readonly root: string;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly files: readonly ReadFile[];
  readonly rules: readonly ActiveRule<Rule>[];
}

/** @hime5 fu4.typescript-findings.concurrent */
const CONCURRENT = { concurrency: "unbounded" } as const;

const findingOf = ({ path, ...diagnostic }: Diagnostic): Finding => ({
  ...diagnostic,
  file: path,
});

/** @stability experimental */
export const typeScriptFindings = ({
  root,
  settings,
  files,
  rules,
}: TypeScriptInput): Effect.Effect<readonly Finding[], Fu4Error> =>
  Effect.gen(function* typeScript() {
    const addon = yield* native;
    const projectForFile = projectsOf(root, addon);
    const parseYaml = yamlParser(addon);
    const results = yield* Effect.forEach(
      files,
      (file) =>
        runFile({
          path: file.path,
          kind: file.kind,
          source: file.source,
          rules,
          settings,
          project: projectForFile(),
          parseScript: scriptParser(addon),
          parseYaml,
        }),
      CONCURRENT,
    );
    return pipe(Arr.flatten(results), Arr.map(findingOf));
  });
