# @r_masseater/fu4-rules

![fu4 logo](logo.svg)

The official rules of [fu4](https://github.com/masseater/fu4), the linter for GitHub Actions workflows: the checks of [actionlint](https://github.com/rhysd/actionlint), the audits of [zizmor](https://docs.zizmor.sh) and a few practices, written as fu4 rules and turned on by configs that go in the `extends` of the `fu4` key in the `vite.config.ts` of a [Vite+](https://viteplus.dev) repository.

## Core Concepts

- **Plugin**: one of `actionlint`, `zizmor` and `practices`.
- **Config function**: `recommended()` turns on all three, and `actionlint()`, `zizmor()` and `practices()` turn on the rules of one.
- **Online audit**: a zizmor audit that asks GitHub. It runs only with `zizmor: { online: true }`, and the run fails when GitHub does not answer.

## Usage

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
    extends: [
      recommended({
        actionlint: { "config-variables": ["DEPLOY_ENV"] },
        zizmor: { rules: { "forbidden-uses": { config: { deny: ["tj-actions/*"] } } } },
      }),
    ],
    rules: { "practices/full-history-checkout": "off" },
  },
  run: { tasks: { fu4: fu4().task } },
});
```

`recommended()` turns on every rule that can report with the options given: the five online audits wait for `zizmor: { online: true }`, and `zizmor/forbidden-uses` for its list. `actionlint()`, `zizmor()` and `practices()` each turn on one of the three plugins, so a repository can extend only the ones it wants. `zizmor()` also turns on `actionlint/syntax-check`, which reports the files that the audits cannot read.

The inputs and outputs of an action pinned to a commit are checked against the `action.yml` of that commit. The first run that sees a commit fetches the file from GitHub and keeps it in the cache directory of the user, so later runs need no network.

`vp run fu4 --fix` writes the fixes that zizmor marks as safe: those of `zizmor/bot-conditions`, `zizmor/dependabot-cooldown`, `zizmor/obfuscation` and `zizmor/unsound-condition`, and the one of `zizmor/cache-poisoning` that sets the `cache-mode` key of a workflow or a job to `none`. The other findings need a decision, and actionlint has no fixes.

The helpers for writing a workflow rule of your own, such as `workflowRule`, are in `@r_masseater/fu4-rules/rules`.

## Skills

The package ships agent skills in `skills/`. Add `permissions: { "@r_masseater/fu4-rules": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links them into the skill directories of your agents.

- [configure-official-rules](skills/configure-official-rules/SKILL.md): choose the official rules and set their options
