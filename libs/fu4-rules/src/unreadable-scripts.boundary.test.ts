import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { lintText } from "@r_masseater/fu4";
import { Array as Arr, Effect, FileSystem, ManagedRuntime, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";
import { DOCS } from "./messages.test.fixture.ts";

/** @hime5 fu4-rules.test.unreadable-scripts.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

const found = Effect.fn(function* found(step: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const root = yield* fileSystem.makeTempDirectory({ prefix: "fu4-unreadable-scripts-" });
  const findings = yield* lintText({
    root,
    path: ".github/workflows/ci.yml",
    text: `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - ${step}`,
    config: actionlint(),
  });
  return pipe(
    findings,
    Arr.map(
      ({ line, column, message }) =>
        `${String(line)}:${String(column)} ${Str.replace(DOCS, "")(message)}`,
    ),
  );
});

const unreadable = (at: string, reason: string): string =>
  `${at} this script cannot be read as bash: ${reason}`;

/** @hime5 fu4-rules.test.unreadable-scripts.no-fi */
const NO_FI = '"fi" is missing for this "if"';

test.each([
  {
    wrong: "an if that no fi closes",
    script: "echo a\nif [ -f a ]; then\n  echo b\n",
    at: "8:11",
    reason: NO_FI,
  },
  {
    wrong: "an if in a loop that no fi closes",
    script: "for a in b; do\n  if c; then\n    echo d\ndone\n",
    at: "8:13",
    reason: NO_FI,
  },
  {
    wrong: "an if without then",
    script: "if a\n  echo b\nfi\n",
    at: "7:11",
    reason: '"then" is missing for this "if"',
  },
  {
    wrong: "an elif without then",
    script: "if a; then\n  b\nelif c\n  d\nfi\n",
    at: "9:11",
    reason: '"then" is missing for this "elif"',
  },
  {
    wrong: "a second else",
    script: "if a; then\n  b\nelse\n  c\nelse\n  d\nfi\n",
    at: "11:11",
    reason: '"else" is not expected here',
  },
  {
    wrong: "a loop that no done closes",
    script: "while a; do\n  b\n",
    at: "7:11",
    reason: '"done" is missing for this "while"',
  },
  {
    wrong: "a case that no esac closes",
    script: "case $a in\n  b) c ;;\n",
    at: "7:11",
    reason: '"esac" is missing for this "case"',
  },
  {
    wrong: "a function that no brace closes",
    script: "f() {\n  a\n",
    at: "7:15",
    reason: '"}" is missing for this "{"',
  },
  {
    wrong: "a double quote that nothing closes",
    script: 'echo a\necho "b\necho c\n',
    at: "8:16",
    reason: "this double quote is not closed",
  },
  {
    wrong: "a single quote that nothing closes",
    script: "echo a\necho it's b\n",
    at: "8:18",
    reason: "this single quote is not closed",
  },
  {
    wrong: "a backquote that nothing closes",
    script: "echo `date\n",
    at: "7:16",
    reason: "this backquote is not closed",
  },
  {
    wrong: "a command substitution that nothing closes",
    script: "a=$(b\necho c\n",
    at: "7:13",
    reason: '")" is missing for this "$("',
  },
  {
    wrong: "a here-document that nothing ends",
    script: "cat <<EOF\na\n",
    at: "7:17",
    reason: "this here-document is not closed",
  },
  {
    wrong: "a here-document whose end is indented",
    script: "if a; then\n  cat <<EOF\n  b\n  EOF\nfi\n",
    at: "10:13",
    reason: '"EOF" does not end the here-document because it is indented',
  },
  {
    wrong: "a here-document whose end is indented with spaces, not tabs",
    script: "cat <<-EOF\na\n  EOF\n",
    at: "9:13",
    reason: '"EOF" does not end the here-document because it is indented',
  },
  {
    wrong: "a fi that closes nothing",
    script: "echo a\nfi\n",
    at: "8:11",
    reason: '"fi" is not expected here',
  },
  {
    wrong: "a pipe into nothing",
    script: "echo a |\n",
    at: "7:19",
    reason: "a command is missing here",
  },
  {
    wrong: "a redirect into nothing",
    script: "echo a >\n",
    at: "7:18",
    reason: 'something after this ">" is wrong',
  },
  {
    wrong: "a test without a semicolon after it",
    script: "if [ a ] then\n  b\nfi\n",
    at: "7:11",
    reason: 'something after this "if" is wrong',
  },
  {
    wrong: "a branch without a command",
    script: "if a; then\n  # b\nfi\n",
    at: "7:17",
    reason: 'a command is missing after this "then"',
  },
  {
    wrong: "a double semicolon outside case",
    script: "echo a;;\n",
    at: "7:17",
    reason: '";;" is not expected here',
  },
  {
    wrong: "a parenthesis that nothing closes",
    script: "print(\n",
    at: "7:16",
    reason: '")" is missing for this "("',
  },
  {
    wrong: "a test that no bracket closes",
    script: "[ -f a\n",
    at: "7:11",
    reason: '"]" is missing for this "["',
  },
  {
    wrong: "a call written as in Python",
    script: "import os\nprint(os)\n",
    at: "8:16",
    reason: '"(" is not expected here',
  },
])("reports $wrong, at its line in the file", ({ script, at, reason }) =>
  Effect.gen(function* stopped() {
    const indented = Str.replaceAll(/^(?=.)/gmu, "          ")(script);
    const messages = yield* found(`run: |\n${indented}`);

    expect(messages).toStrictEqual([unreadable(at, reason)]);
  }).pipe(services.runPromise),
);

test.each([
  { style: "folded", step: "run: >-\n          echo a;\n          echo 'b\n", at: "8:16" },
  { style: "plain", step: "run: echo a;\n          echo 'b\n", at: "7:16" },
  { style: "double-quoted", step: 'run: "echo \\"a\\"\\necho \'b"\n', at: "6:32" },
  { style: "single-quoted", step: "run: 'echo ''a'' ''b'\n", at: "6:26" },
  {
    style: "shared",
    step: "run: &script |\n          echo a\n          echo 'b\n      - run: *script\n",
    at: "8:16",
  },
  {
    style: "literal, after an expression with Japanese in it,",
    step: `run: |\n          echo "\${{ '日本語' }}"\n          echo 'b\n`,
    at: "8:16",
  },
])("points into a $style script", ({ step, at }) =>
  Effect.gen(function* pointed() {
    const messages = yield* found(step);

    expect(messages).toStrictEqual([unreadable(at, "this single quote is not closed")]);
  }).pipe(services.runPromise),
);

test("still reports what comes before a statement that the parser misreads", () =>
  Effect.gen(function* misread() {
    const messages = yield* found(`run: |\n          echo $A\n          echo "\${a:$b}"\n`);

    expect(messages).toStrictEqual([
      "7:16 shellcheck reported issue in this script: SC2086:info:1:6: Double quote to prevent globbing and word splitting",
    ]);
  }).pipe(services.runPromise));

test("still reports a variable without quotes in a script that bash can read", () =>
  Effect.gen(function* unquoted() {
    const messages = yield* found("run: echo $A\n");

    expect(messages).toStrictEqual([
      "6:19 shellcheck reported issue in this script: SC2086:info:1:6: Double quote to prevent globbing and word splitting",
    ]);
  }).pipe(services.runPromise));

test.each([
  { readable: "a script that bash can read", step: "run: if a; then echo b; fi\n" },
  { readable: "a dollar sign before a backslash", step: 'run: echo "$\\(a"\n' },
  { readable: "an offset read from a variable", step: `run: echo "\${a:$b}"\n` },
  { readable: "a number built from a variable", step: 'run: echo "$((10#$a)) $((0x$b))"\n' },
  { readable: "a quoted slash in a substitution", step: `run: echo "\${a//'/'/'_'}"\n` },
  { readable: "a here-string after a redirect", step: 'run: grep a >/dev/null <<<"$b"\n' },
  { readable: "an array named _", step: "run: _=(a b)\n" },
  {
    readable: "a loop over the arguments of a function",
    step: 'run: |\n          f() { for a do echo "$a"; done; }\n          f b\n',
  },
  { readable: "a script for PowerShell", step: "run: if ($a) { b }\n        shell: pwsh\n" },
  { readable: "a script for Python", step: "run: print('it''s')\n        shell: python\n" },
  { readable: "a script for Node.js", step: "run: f(`a`)\n        shell: node {0}\n" },
])("reports nothing for $readable", ({ step }) =>
  Effect.gen(function* readable() {
    const messages = yield* found(step);

    expect(messages).toStrictEqual([]);
  }).pipe(services.runPromise),
);
