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

/** @hime5 fu4-rules.test.unpinned-uses.policies */
type Policies = Readonly<Record<string, string>>;

/** @hime5 fu4-rules.test.unpinned-uses.hooks-url */
const HOOKS = "https://github.com/pre-commit/pre-commit-hooks";

const configOf = (repo: string, rev: string): string =>
  `repos:\n  - repo: ${repo}\n    rev: ${rev}\n    hooks:\n      - id: check-yaml\n`;

const unpinnedIn = Effect.fn(function* unpinnedIn(text: string, policies: Policies) {
  const found = yield* lintFiles(fu4(), {
    files: { ".pre-commit-config.yaml": text },
    settings: zizmor({ rules: { "unpinned-uses": { config: { policies } } } }),
  });
  return pipe(
    found,
    Arr.filter(({ rule }) => rule === "zizmor/unpinned-uses"),
    Arr.map(({ line, column, message }) => `${String(line)}:${String(column)} ${message}`),
  );
});

test.each<{ readonly repo: string; readonly policies: Policies; readonly required: string }>([
  { repo: HOOKS, policies: {}, required: "blanket" },
  { repo: "https://example.com/hooks.git", policies: {}, required: "blanket" },
  {
    repo: "git@github.com:pre-commit/pre-commit-hooks",
    policies: { "*": "any", "pre-commit/*": "hash-pin" },
    required: "pre-commit/*",
  },
])("flags the rev of the pre-commit repository $repo", ({ repo, policies, required }) =>
  Effect.gen(function* flagged() {
    const [only = "", ...more] = yield* unpinnedIn(configOf(repo, "v2.3.0"), policies);

    expect(more).toStrictEqual([]);
    expect(Str.startsWith("3:10 ")(only)).toBe(true);
    expect(only).toContain(`is not pinned to a hash (required by ${required} policy)`);
  }).pipe(services.runPromise),
);

test.each<{ readonly repo: string; readonly rev: string; readonly policies: Policies }>([
  { repo: HOOKS, rev: "3e8a8703264a2f4a69428a0aa4dcb512790b2c8c", policies: {} },
  { repo: HOOKS, rev: SHA_256, policies: {} },
  { repo: HOOKS, rev: "v2.3.0", policies: { "pre-commit/pre-commit-hooks": "ref-pin" } },
  {
    repo: "git@github.com:pre-commit/pre-commit-hooks",
    rev: "v2.3.0",
    policies: { "pre-commit/pre-commit-hooks": "ref-pin" },
  },
])("passes $repo at $rev under $policies", ({ repo, rev, policies }) =>
  Effect.gen(function* passed() {
    const found = yield* unpinnedIn(configOf(repo, rev), policies);

    expect(found).toStrictEqual([]);
  }).pipe(services.runPromise),
);
