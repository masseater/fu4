import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { defineRule, fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, Option, Result, Schema, pipe } from "effect";
import { afterAll, describe, expect, test } from "vite-plus/test";

import RAW_CASES from "#/fixtures/script-cases.json" with { type: "json" };
import type { Dialect, ScriptParser } from "#/scripts/index.ts";

import { installCommands, isAdhocInstall } from "./adhoc-packages.ts";
import { environmentWrites } from "./github-env.ts";
import { isPublishCommand, publishCommands } from "./use-trusted-publishing.ts";

type RuleContext = Parameters<Parameters<typeof defineRule>[0]["check"]>[0];

/** @hime5 fu4-zizmor-audits.test.script-commands.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-zizmor-audits.test.script-commands.script-parser */
const scriptParser = Effect.gen(function* scriptParser() {
  const parsers: ScriptParser[] = [];
  const capture = defineRule({
    meta: { description: "Captures the script parser", kinds: ["workflow"] },
    check: (context: RuleContext) => {
      parsers.push(context.parseScript);
    },
  });
  yield* lintFiles(fu4(), {
    files: { ".github/workflows/capture.yml": "" },
    settings: {
      plugins: { capture: { rules: { capture } } },
      rules: { "capture/capture": "error" },
    },
  });
  return Option.getOrThrow(Arr.head(parsers));
});

const withParser = (use: (parse: ScriptParser) => void): Promise<void> =>
  scriptParser.pipe(Effect.map(use), services.runPromise);

/** @hime5 fu4-zizmor-audits.test.script-commands.script-cases */
const ScriptCases = Schema.Array(Schema.Tuple([Schema.String, Schema.Boolean]));

/** @hime5 fu4-zizmor-audits.test.script-commands.args-cases */
const ArgsCases = Schema.Array(Schema.Tuple([Schema.Array(Schema.String), Schema.Boolean]));

/** @hime5 fu4-zizmor-audits.test.script-commands.cases */
const Cases = Schema.Struct({
  BASH_WRITES: ScriptCases,
  CMD_WRITES: Schema.Array(Schema.String),
  PWSH_WRITES: ScriptCases,
  PUBLISH_COMMANDS: ArgsCases,
  PWSH_PUBLISHES: ScriptCases,
  INSTALL_COMMANDS: ArgsCases,
  PWSH_INSTALLS: ScriptCases,
});

const {
  BASH_WRITES,
  CMD_WRITES,
  PWSH_WRITES,
  PUBLISH_COMMANDS,
  PWSH_PUBLISHES,
  INSTALL_COMMANDS,
  PWSH_INSTALLS,
} = Result.getOrThrow(Schema.decodeUnknownResult(Cases)(RAW_CASES));

const writes =
  (dialect: Dialect, script: string) =>
  (parse: ScriptParser): boolean =>
    Arr.isReadonlyArrayNonEmpty(environmentWrites(parse)(dialect, script));

const expectedSpans = (line: string, expected: boolean): readonly string[] => {
  if (expected) {
    return [line];
  }
  return [];
};

describe("github-env", () => {
  test.each(BASH_WRITES)("bash %j", (script, expected) =>
    withParser((parse) => {
      expect(writes("bash", script)(parse)).toBe(expected);
    }),
  );

  test.each(CMD_WRITES)("cmd %j", (script) =>
    withParser((parse) => {
      expect(writes("cmd", script)(parse)).toBe(true);
    }),
  );

  test.each(PWSH_WRITES)("pwsh %j", (script, expected) =>
    withParser((parse) => {
      expect(writes("pwsh", script)(parse)).toBe(expected);
    }),
  );
});

const wrapped = (line: string): string => `Write-Host '🦀'\n${line}\nWrite-Host done`;

const spans = (commands: readonly { readonly text: string }[]): readonly string[] =>
  pipe(
    commands,
    Arr.map((command) => command.text),
  );

describe("use-trusted-publishing", () => {
  test.each(PUBLISH_COMMANDS)("%j", ([name = "", ...args], expected) =>
    withParser((parse) => {
      const line = Arr.join([name, ...args], " ");

      expect(isPublishCommand(name)(args)).toBe(expected);
      expect(spans(publishCommands(parse)("bash", line))).toStrictEqual(
        expectedSpans(line, expected),
      );
    }),
  );

  test.each(PWSH_PUBLISHES)("pwsh %j", (line, expected) =>
    withParser((parse) => {
      const found = publishCommands(parse)("pwsh", wrapped(line));

      expect(spans(found)).toStrictEqual(expectedSpans(line, expected));
    }),
  );
});

describe("adhoc-packages", () => {
  test.each(INSTALL_COMMANDS)("%j", ([name = "", ...args], expected) =>
    withParser((parse) => {
      const line = Arr.join([name, ...args], " ");

      expect(isAdhocInstall(name)(args)).toBe(expected);
      expect(spans(installCommands(parse)("bash", line))).toStrictEqual(
        expectedSpans(line, expected),
      );
    }),
  );

  test.each(PWSH_INSTALLS)("pwsh %j", (line, expected) =>
    withParser((parse) => {
      const found = installCommands(parse)("pwsh", wrapped(line));

      expect(spans(found)).toStrictEqual(expectedSpans(line, expected));
    }),
  );
});
