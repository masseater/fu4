# @r_masseater/fu4-rules

![fu4 logo](logo.svg)

The official rules of [fu4](https://github.com/masseater/fu4), the linter for GitHub Actions workflows: the checks of [actionlint](https://github.com/rhysd/actionlint), the audits of [zizmor](https://docs.zizmor.sh) and a few practices, written as fu4 rules and turned on by configs that go in the `extends` of the `fu4` key in the `vite.config.ts` of a [Vite+](https://viteplus.dev) repository.

## Core Concepts

- **Plugin**: one of `actionlint`, `zizmor` and `practices`.
- **Config function**: `recommended()` turns on all three, and `actionlint()`, `zizmor()` and `practices()` turn on one.
- **Online audit**: a zizmor audit that asks GitHub. It runs only with `zizmor: { online: true }`.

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
        actionlint: { "self-hosted-runner": { labels: ["gpu"] } },
        zizmor: { online: true },
      }),
    ],
    rules: { "practices/full-history-checkout": "off" },
  },
  run: { tasks: { fu4: fu4().task } },
});
```

`recommended()` turns on everything. `actionlint()`, `zizmor()` and `practices()` each turn on one of the three plugins, so a repository can extend only the ones it wants. zizmor works offline unless `zizmor: { online: true }` is set.

`vp exec fu4 --fix` corrects the findings of `zizmor/bot-conditions`, `zizmor/dependabot-cooldown`, `zizmor/obfuscation` and `zizmor/unsound-condition`, the audits whose fix zizmor marks as safe, and turns the cache off for `zizmor/cache-poisoning` where the action takes a cache mode. The other findings need a decision, and actionlint has no fixes.

The helpers for writing a workflow rule of your own, such as `workflowRule`, are in `@r_masseater/fu4-rules/rules`.

## Skills

- [configure-official-rules](skills/configure-official-rules/SKILL.md): choose the official rules and set their options
