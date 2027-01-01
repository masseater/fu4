---
name: lint-github-workflows
description: Use when a repository must lint its GitHub Actions workflows, action.yml files, Dependabot config or pre-commit configs with @r_masseater/fu4 and the official rules of @r_masseater/fu4-rules (actionlint's checks, zizmor's security audits and a few practices in one run), configured in the fu4 key of vite.config.ts, and when that lint has to be tuned - a check turned off for some files, a file left out, self-hosted runner labels or configuration variables accepted, the audits that query GitHub turned on, or an official rule's options set (see configure-official-rules). Also use when fu4 fails with 0 enabled rules, fails on an unknown rule id, reports nothing although it should, or when vite.config.ts fails to load after fu4 was added. For writing a new check, use write-workflow-rules.
---

# lint-github-workflows

`fu4` reads its settings from the `fu4` key of `vite.config.ts` in the directory it runs in. The linter has no rules of its own: with no `extends` and no `rules` it fails with `有効なルールが 0 個` (0 enabled rules) rather than passing, and the official rules come only from the functions of `@r_masseater/fu4-rules`.

## Setup

Install the packages and the peers they need: `vp add -D @r_masseater/vpa @r_masseater/fu4 @r_masseater/fu4-rules`. They need Node.js 26.13.1 or later, and the parser is a native addon for `darwin-arm64`, `linux-x64-gnu` and `win32-x64-msvc` only; on another platform every run fails while loading the addon.

Write the `fu4` key and the task. `recommended()` turns on the rules of the `actionlint`, `zizmor` and `practices` plugins, except a few audits that need an option.

```ts
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fu4: { extends: [recommended()] },
  run: {
    tasks: {
      fu4: fu4().task,
      verify: { command: [], dependsOn: ["fu4"] },
    },
  },
});
```

Run `vp run fu4` in the directory that holds `vite.config.ts`, which must be inside a Git repository. It prints each finding with its rule, file, line and column, and exits with 1 when there is any. Import `fu4` as a value, as above: that import is what gives `defineConfig` the type of the `fu4` key.

## Core Patterns

### Know which files are linted

Without arguments `fu4` lints the files Git lists (tracked, or untracked and not ignored) among `.github/workflows/*.yml`, `.github/workflows/*.yaml`, `**/action.yml`, `**/action.yaml`, `.github/dependabot.yml`, `.github/dependabot.yaml`, `.pre-commit-config.yaml` and `.pre-commit-hooks.yaml`, minus the files that match `ignores`. Arguments (`vp run fu4 .github/workflows/ci.yml`) narrow the list.

The place decides how a file is read, as it does for GitHub: a YAML file directly in `.github/workflows` is a workflow whatever its name, so `.github/workflows/action.yml` is checked as a workflow, and every other `action.yml` is an action.

A file gets the same findings when it is linted alone, with the others or again: what a rule finds in one file never changes what it reports for another.

A listed file is never passed over. A file that cannot be read as what its place says, such as a `dependabot.yml` with a wrong value, is reported by `actionlint/syntax-check`, and a `run` script that bash cannot read by `actionlint/shellcheck`.

### Turn one rule off, everywhere or for some files

Every rule id is `<plugin>/<rule>`: `actionlint/<rule>`, `zizmor/<audit>` or `practices/<rule>`. Print the ids that `recommended()` turns on with:

```sh
node --input-type=module -e 'import { recommended } from "@r_masseater/fu4-rules"; console.log(Object.keys(recommended().rules ?? {}).join("\n"));'
```

The key's own `rules` come after the configs in `extends` and win. `overrides` apply in order to the files that match their `files` globs; `ignores` removes files from the run entirely. A glob of either that matches no linted file fails the run with `効いていない設定がある`, so remove it together with the file. A rule is `"error"`, `"off"` or `["error", options]`; there is no warning level, so a check the team is still fixing is `"off"`.

```ts
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fu4: {
    extends: [recommended()],
    rules: { "zizmor/unpinned-uses": "off" },
    overrides: [
      {
        files: [".github/workflows/release.yml"],
        rules: { "practices/full-history-checkout": "off" },
      },
    ],
    ignores: [".github/workflows/vendored-*.yml"],
  },
  run: { tasks: { fu4: fu4().task } },
});
```

### Let the linter correct what it can

```sh
vp run fu4 --fix
```

It writes the corrections that the findings carry and reports what is left. The official rules correct only what zizmor itself treats as a safe fix.

### Pass options to the official rules

Options for actionlint's checks and zizmor's audits, the audits that `recommended()` leaves out, and what to do when an action pinned to a commit cannot be fetched are in <skill:@r_masseater/fu4-rules#configure-official-rules>.

### Lint from code

`checkSettings(fu4(), { root, settings, selected })` from `@r_masseater/vpa/run` runs the linter on the repository at `root` with the given settings instead of those in its `vite.config.ts`, as an Effect, and gives the same findings as the command, rules written in Rust included. `selected` lists the files to lint; an empty list lints them all.

```ts
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";
import { checkSettings } from "@r_masseater/vpa/run";
import { Effect } from "effect";

const { findings } = await Effect.runPromise(
  checkSettings(fu4(), {
    root: process.cwd(),
    settings: recommended(),
    selected: [".github/workflows/ci.yml"],
  }).pipe(Effect.provide(nodeServices)),
);
for (const { file, line, column, rule, message } of findings) {
  console.log(`${file}:${line}:${column} ${rule} ${message}`);
}
```

To lint text that is not in a repository, such as in a test, use `lintFiles` from `@r_masseater/vpa-lintframe/testing` as <skill:@r_masseater/fu4#write-workflow-rules> shows.

## Common Mistakes

### HIGH: naming a rule without its plugin

```ts
export default defineConfig({
  fu4: { extends: [recommended()], rules: { "unpinned-uses": "off" } },
});
```

An id that is not `<plugin>/<rule>` of a plugin the config registers fails the run before any file is read, with the id in the message. Write `"zizmor/unpinned-uses": "off"`, and copy ids from the command above.

### HIGH: writing `"warn"`

A rule is `"error"` or `"off"`. `"warn"` fails the decoding of the key, because a finding either fails the check or is not a rule.

### HIGH: using `fu4` without rules

`fu4: {}` and `fu4: { plugins: { ... } }` enable no rule, and the run fails with 0 enabled rules. Put `recommended()` in `extends`, or name each rule in `rules`.

## Completion

Run `vp run fu4` in the directory with `vite.config.ts` and check that:

- it prints findings of each plugin you expect on a file known to break one of its rules (a pass on such a file means the rules are not turned on);
- every rule you turned off for some files is absent from those files, and ignored files never appear;
- the exit code is 1 exactly when a finding remains.

If the config fails to load, the message names the import that failed.

## 出典

- [README.md](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/README.md)
- [config/types.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/config/types.ts)
- [linter.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/linter.ts)
- [lint.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/lint.ts)
- [source/kind.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/source/kind.ts)
- [lint.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/lint.boundary.test.ts)
