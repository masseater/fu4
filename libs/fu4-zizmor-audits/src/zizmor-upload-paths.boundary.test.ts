import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  Effect,
  ManagedRuntime,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmorWith } from "./plugin.ts";

/** @hime5 fu4-zizmor-audits.test.upload-paths.split-case */
const SplitCase = Schema.Struct({
  id: Schema.String,
  input: Schema.String,
  output: Schema.Array(Schema.String),
});

/** @hime5 fu4-zizmor-audits.test.upload-paths.recorded */
const recorded = zizmorUnits(Schema.Struct({ splitPatterns: Schema.Array(SplitCase) }));

/** @hime5 fu4-zizmor-audits.test.upload-paths.uploaded */
interface Uploaded {
  readonly id: string;
  readonly file: string;
  readonly paths: readonly string[];
  readonly isPath: boolean;
}

/** @hime5 fu4-zizmor-audits.test.upload-paths.replaced-line */
const REPLACED_LINE = 1;

const asWorkspace = (line: string): string => {
  const text = Str.trim(line);
  if (Str.isEmpty(text)) {
    return line;
  }
  if (Str.startsWith("#")(text)) {
    return Str.replace(text, "# .")(line);
  }
  return Str.replace(text, ".")(line);
};

const uploadsOf = ({ id, input, output }: typeof SplitCase.Type): readonly Uploaded[] => {
  const lines = Str.split("\n")(input);
  return pipe(
    lines,
    Arr.map((line, index) => ({
      id: `${id} ${line}`,
      file: `.github/workflows/${String(index)}.yml`,
      paths: [
        ...Arr.take(lines, index),
        asWorkspace(line),
        ...Arr.drop(lines, index + REPLACED_LINE),
      ],
      isPath: Arr.contains(output, Str.trim(line)),
    })),
  );
};

const workflowOf = (paths: readonly string[]): string =>
  pipe(
    [
      "on: push",
      "jobs:",
      "  test:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - uses: actions/upload-artifact@v4",
      "        with:",
      "          path: |2",
      ...pipe(
        paths,
        Arr.map((line) => `            ${line}`),
      ),
      "      - uses: actions/checkout@v4",
    ],
    Arr.join("\n"),
  );

/** @hime5 fu4-zizmor-audits.test.upload-paths.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("an upload holds the workspace when a line that zizmor reads as a path names it", () =>
  Effect.gen(function* matchesZizmorPaths() {
    const { splitPatterns } = yield* recorded;
    const uploads = pipe(splitPatterns, Arr.flatMap(uploadsOf));
    const found = yield* lintFiles(fu4(), {
      files: pipe(
        uploads,
        Arr.map(({ file, paths }) => [file, workflowOf(paths)] as const),
        Rec.fromEntries,
      ),
      settings: {
        plugins: { zizmor: zizmorWith({}).plugin },
        rules: { "zizmor/artipacked": "error" },
      },
    });
    const outcomes = pipe(
      uploads,
      Arr.map(({ id, file, isPath }): Outcome => ({
        id,
        want: isPath,
        have: !pipe(
          found,
          Arr.some((each) => each.file === file),
        ),
      })),
    );

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));
