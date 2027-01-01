import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import type { SHELL } from "@r_masseater/fu4-rule-kit/commands";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  Effect,
  ManagedRuntime,
  Record as Rec,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { afterAll, describe, expect, test } from "vite-plus/test";

import RAW_CASES from "#/fixtures/script-cases.json" with { type: "json" };

import { zizmorWith } from "./plugin.ts";

/** @hime5 fu4-zizmor-audits.test.script-commands.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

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

type ScriptCase = (typeof ScriptCases.Type)[number];

/** @hime5 fu4-zizmor-audits.test.script-commands.linted */
interface Linted {
  readonly rule: "adhoc-packages" | "github-env" | "use-trusted-publishing";
  readonly shell: (typeof SHELL)["bash" | "cmd" | "pwsh"];
  readonly cases: readonly ScriptCase[];
}

/** @hime5 fu4-zizmor-audits.test.script-commands.run-indent */
const INDENT = "          ";

/** @hime5 fu4-zizmor-audits.test.script-commands.command-place */
const COMMAND = { line: 9, column: INDENT.length + "x".length } as const;

/** @hime5 fu4-zizmor-audits.test.script-commands.wrapped */
const WRAPPED = "wrapped";

const placeOf = (...place: readonly (number | string | undefined)[]): string =>
  pipe(place, Arr.map(String), Arr.join(":"));

const fileOf = (index: number): string => `.github/workflows/${String(index)}.yml`;

const workflowOf = (shell: string, script: string): string =>
  pipe(
    [
      "on: workflow_run",
      "jobs:",
      "  test:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      `      - shell: ${shell}`,
      "        run: |",
      ...pipe(
        ["echo '🦀'", ...Str.split("\n")(script), "echo done"],
        Arr.map((line) => `${INDENT}${line}`),
      ),
    ],
    Arr.join("\n"),
  );

/** @hime5 fu4-zizmor-audits.test.script-commands.outcome */
type Outcome = readonly [string, readonly string[]];

const filesOf = ({ shell, cases }: Linted): Readonly<Record<string, string>> =>
  pipe(
    cases,
    Arr.map(([script], index) => [fileOf(index), workflowOf(shell, script)] as const),
    Rec.fromEntries,
  );

const marked = (given: Linted): Promise<readonly Outcome[]> =>
  lintFiles(fu4(), {
    files: filesOf(given),
    settings: {
      plugins: { zizmor: zizmorWith({}).plugin },
      rules: { [`zizmor/${given.rule}`]: "error" },
    },
  }).pipe(
    Effect.map((found) =>
      pipe(
        given.cases,
        Arr.map(([script], index): Outcome => [
          script,
          pipe(
            found,
            Arr.filter(({ file }) => file === fileOf(index)),
            Arr.map(({ line, column, length = WRAPPED }) => placeOf(line, column, length)),
          ),
        ]),
      ),
    ),
    services.runPromise,
  );

const lengthOnLine = (script: string): number | string => {
  if (Str.includes("\n")(script)) {
    return WRAPPED;
  }
  return script.length;
};

const commandsMarked = (cases: readonly ScriptCase[]): readonly Outcome[] =>
  pipe(
    cases,
    Arr.map(([script, expected]): Outcome => {
      if (expected) {
        return [script, [placeOf(COMMAND.line, COMMAND.column, lengthOnLine(script))]];
      }
      return [script, []];
    }),
  );

const writes = (given: Linted): Promise<readonly ScriptCase[]> =>
  Effect.promise(() => marked(given)).pipe(
    Effect.map(
      Arr.map(([script, places]): ScriptCase => [script, Arr.isReadonlyArrayNonEmpty(places)]),
    ),
    services.runPromise,
  );

const asScripts = (cases: typeof ArgsCases.Type): readonly ScriptCase[] =>
  pipe(
    cases,
    Arr.map(([args, expected]): ScriptCase => [Arr.join(args, " "), expected]),
  );

describe("github-env", () => {
  test("finds writes to the environment files in bash", () =>
    expect(
      writes({ rule: "github-env", shell: "bash", cases: BASH_WRITES }),
    ).resolves.toStrictEqual(BASH_WRITES));

  test("finds writes to the environment files in cmd", () => {
    const cases = pipe(
      CMD_WRITES,
      Arr.map((script): ScriptCase => [script, true]),
    );

    return expect(writes({ rule: "github-env", shell: "cmd", cases })).resolves.toStrictEqual(
      cases,
    );
  });

  test("finds writes to the environment files in PowerShell", () =>
    expect(
      writes({ rule: "github-env", shell: "pwsh", cases: PWSH_WRITES }),
    ).resolves.toStrictEqual(PWSH_WRITES));
});

/** @hime5 fu4-zizmor-audits.test.script-commands.command-tables */
const TABLES = [
  ["use-trusted-publishing", "bash", asScripts(PUBLISH_COMMANDS)],
  ["use-trusted-publishing", "pwsh", PWSH_PUBLISHES],
  ["adhoc-packages", "bash", asScripts(INSTALL_COMMANDS)],
  ["adhoc-packages", "pwsh", PWSH_INSTALLS],
] as const;

test.each(TABLES)("%s marks the whole command in %s", (rule, shell, cases) =>
  expect(marked({ rule, shell, cases })).resolves.toStrictEqual(commandsMarked(cases)),
);
