import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmor } from "./configs.ts";

/** @hime5 fu4-rules.test.unpinned-uses.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.unpinned-uses.sha-256-commit */
const SHA_256 = "5555555555555555555555555555555555555555555555555555555555555555";

/** @hime5 fu4-rules.test.unpinned-uses.once */
const ONCE = 1;

/** @hime5 fu4-rules.test.unpinned-uses.hooks-url */
const HOOKS = "https://github.com/pre-commit/pre-commit-hooks";

const configOf = (repo: string, rev: string): string =>
  `repos:\n  - repo: ${repo}\n    rev: ${rev}\n    hooks:\n      - id: check-yaml\n`;

const unpinnedIn = Effect.fn(function* unpinnedIn(text: string) {
  const found = yield* lintFiles(fu4(), {
    files: { ".pre-commit-config.yaml": text },
    settings: zizmor(),
  });
  return pipe(
    found,
    Arr.filter(({ rule }) => rule === "zizmor/unpinned-uses"),
    Arr.map(({ line, column, message }) => `${String(line)}:${String(column)} ${message}`),
  );
});

test.each([HOOKS, "https://example.com/hooks.git", "git@github.com:pre-commit/pre-commit-hooks"])(
  "flags the rev of the pre-commit repository %s",
  (repo) =>
    Effect.gen(function* flagged() {
      const [only = "", ...more] = yield* unpinnedIn(configOf(repo, "v2.3.0"));

      expect(more).toStrictEqual([]);
      expect(Str.startsWith("3:10 ")(only)).toBe(true);
      expect(only).toContain("is not pinned to a hash");
    }).pipe(services.runPromise),
);

test.each(["3e8a8703264a2f4a69428a0aa4dcb512790b2c8c0", "3e8a8703264a2f4a69428a0aa4dcb512790b2c8"])(
  "flags the rev %s, which has the letters of a commit but not its length",
  (rev) =>
    Effect.gen(function* flagged() {
      const found = yield* unpinnedIn(configOf(HOOKS, rev));

      expect(found).toHaveLength(ONCE);
    }).pipe(services.runPromise),
);

test.each(["3e8a8703264a2f4a69428a0aa4dcb512790b2c8c", SHA_256])(
  "passes a pre-commit repository at the commit %s",
  (rev) =>
    Effect.gen(function* passed() {
      const found = yield* unpinnedIn(configOf(HOOKS, rev));

      expect(found).toStrictEqual([]);
    }).pipe(services.runPromise),
);
