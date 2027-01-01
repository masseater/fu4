# @r_masseater/fu4

![fu4 logo](logo.svg)

The linter for GitHub Actions workflows, `action.yml` files, Dependabot configs and pre-commit configs, configured in the `fu4` key of the `vite.config.ts` of a [Vite+](https://viteplus.dev) repository and run as a Vite+ task. This package has no rules, so `fu4` fails with no enabled rules until you add the official ones from `@r_masseater/fu4-rules`, which reimplement the checks of [actionlint](https://github.com/rhysd/actionlint) and the audits of [zizmor](https://docs.zizmor.sh), or rules of your own.

## Core Concepts

- **Kind**: the sort of file a rule sees, such as a workflow, an action, a Dependabot config or a pre-commit config.
- **Rule**: a check with the id `<plugin>/<rule>` that reads the YAML tree and the trees of the `run` scripts.
- **Settings**: values a whole plugin reads, apart from the options of one rule.

## Usage

Requires Node.js 26.13.1 or later and Vite+ 1.10 or later. The parser is a native addon for `darwin-arm64`, `linux-x64-gnu` and `win32-x64-msvc`.

```sh
vp add -D @r_masseater/vpa @r_masseater/fu4 @r_masseater/fu4-rules
```

```ts
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";
// vite.config.ts
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fu4: {
    extends: [recommended()],
    ignores: [".github/workflows/generated-*.yml"],
  },
  run: {
    tasks: {
      fu4: fu4().task,
      verify: { command: [], dependsOn: ["fu4"] },
    },
  },
});
```

```sh
vp run fu4
vp run fu4 .github/workflows/verify.yml
vp run fu4 --fix
```

`--fix` writes the corrections that the findings carry.

It lints the files Git lists among `.github/workflows/*.yml`, `**/action.yml` and `.github/dependabot.yml` (and their `.yaml` forms), `.pre-commit-config.yaml` and `.pre-commit-hooks.yaml`, prints the rule, file, line and column of each finding, and exits with 1 when there is any. The key takes `extends`, `plugins`, `rules`, `overrides` and `ignores`, plus `settings` for the plugins that read them. A rule is `"error"`, `"off"` or `["error", options]`, and its id is `<plugin>/<rule>`.

## Rules of your own

A TypeScript rule receives the YAML tree and the tree of each `run` script, and `meta.kinds`, which every rule must have, picks the kinds of file it sees. A Rust rule receives the YAML tree and the syntax tree of the file as JSON. Both go in `plugins` next to the official ones.

```ts
// rules.ts
import { definePlugin, defineRule } from "@r_masseater/fu4";

const actionDescription = defineRule({
  meta: { description: "An action.yml has a description", kinds: ["action"] },
  check: (context) => {
    const described = context.source.yaml?.children.some((child) => child.value === "description");
    if (described !== true) {
      context.report({ message: "the action has no description", line: 1, column: 1 });
    }
  },
});

export const ci = definePlugin({ rules: { "action-description": actionDescription } });
```

```ts
// vite.config.ts
import { ci } from "./rules.ts";

export default defineConfig({
  fu4: {
    extends: [recommended()],
    plugins: { ci },
    rules: { "ci/action-description": "error" },
  },
});
```

A report may carry `fix: { start, end, text }`, in offsets of `context.source.text`, and `--fix` writes it. YAML nodes carry the same offsets as `start` and `end`. A finding ends with the `meta.docs` URL of its rule.

A Rust rule implements `Rule` of the `fu4` crate, which this repository tags as `fu4-v<version>` for each release, and `nativePlugin(import.meta.url)` loads the crate that sits next to the module.

## Limitations

A Rust rule sees the YAML tree and the syntax tree of each file, but not the trees of the `run` scripts, which only TypeScript rules receive.

## Skills

The package ships agent skills in `skills/`. Add `permissions: { "@r_masseater/fu4": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links them into the skill directories of your agents.

- [lint-github-workflows](skills/lint-github-workflows/SKILL.md): set up fu4 and turn rules off for some files
- [write-workflow-rules](skills/write-workflow-rules/SKILL.md): write a rule of your own in TypeScript
