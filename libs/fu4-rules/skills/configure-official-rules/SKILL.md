---
name: configure-official-rules
description: Use when the official rules of @r_masseater/fu4-rules (actionlint's checks, zizmor's audits and the practices) must be chosen or given options in the fu4 key of vite.config.ts - one plugin instead of recommended(), actionlint's self-hosted runner labels or configuration variables, zizmor's concerns, persona, severity and confidence filters, its unpinned-uses policies, the audits that query GitHub kept off in CI or turned on, or when zizmor fails with invalid zizmor settings or an option set on one config seems ignored. To set up fu4 itself, use lint-github-workflows in @r_masseater/fu4.
---

# configure-official-rules

`@r_masseater/fu4-rules` returns configs for the `extends` of the `fu4` key. `recommended()` turns on every rule of the three plugins; `actionlint()`, `zizmor()` and `practices()` return one plugin each, so a repository can extend only the ones it wants. Rule ids are `actionlint/<rule>`, `zizmor/<audit>` and `practices/<rule>`.

## Core Patterns

### Pass options to actionlint's checks and zizmor's audits

The functions of `@r_masseater/fu4-rules` take the options. `recommended({ actionlint, zizmor })` takes both, and `actionlint()`, `zizmor()` and `practices()` return one plugin each. `actionlint` takes the keys of actionlint's `actionlint.yaml`; `zizmor` takes `concerns`, `persona`, `minSeverity`, `minConfidence`, `online`, `githubHost` and the `rules` section of zizmor's config file.

```ts
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fu4: {
    extends: [
      recommended({
        actionlint: {
          "self-hosted-runner": { labels: ["gpu", "linux-arm"] },
          "config-variables": ["DEPLOY_ENV"],
        },
        zizmor: {
          persona: "regular",
          minSeverity: "low",
          rules: {
            "unpinned-uses": { config: { policies: { "actions/*": "ref-pin", "*": "hash-pin" } } },
            "template-injection": { ignore: ["ci.yml:12"] },
          },
        },
      }),
    ],
  },
  run: { tasks: { fu4: fu4().task } },
});
```

The options go in the key's `settings`. The layers of `extends`, and then the key itself, are merged key by key, so options can also come from several configs, such as a shared preset and `actionlint()` after it. A list is not merged: the list of a later layer replaces the earlier one whole.

### Keep the audits from querying GitHub

`recommended()` sets zizmor's `online` to `false`, so no audit queries GitHub. The audits that do (such as `zizmor/impostor-commit`, `zizmor/stale-action-refs` and `zizmor/known-vulnerable-actions`) run only with `recommended({ zizmor: { online: true } })` and read a token from `ZIZMOR_GITHUB_TOKEN`, `GH_TOKEN` or `GITHUB_TOKEN`, in that order. They are skipped without one, and a failed query is only logged as a warning. Their findings are never remembered between runs. Commits found reachable are cached in `node_modules/.cache/fu4/zizmor-reachable-commits.txt`.

### Extend one plugin

`extends: [zizmor({ online: false }), practices()]` runs the audits and the practices without actionlint's checks. `zizmor({ concerns: ["references"] })` turns on only the audits of one concern.

## Common Mistakes

### HIGH: `zizmor()` on its own without `online: false`

```ts
extends: [actionlint({ "self-hosted-runner": { labels: ["gpu"] } }), zizmor({ persona: "pedantic" })]
```

Only `recommended()` turns the queries off. This config queries GitHub wherever the environment has a token, such as in CI, so a file can get findings there that it does not get on a machine without one. Pass `online: false` to `zizmor()`, or pass its options through `recommended({ zizmor })`.

### MEDIUM: a list written again in a later layer

`extends: [shared, actionlint({ "self-hosted-runner": { labels: ["gpu"] } })]` accepts only `gpu`, whatever labels `shared` accepts, because the later list replaces the earlier one. Write every label in the later list.

### MEDIUM: an invalid zizmor option

A value outside the options, such as `persona: "strict"`, does not get ignored: the first zizmor rule fails the whole run with `fu4 rule zizmor/<audit> failed on <file>: ... invalid zizmor settings`. Fix the value named in the message.

## Completion

Run `vp run fu4` and check that:

- a file that breaks one of the rules you configured is reported with the options applied (a label you accepted is not reported, a policy you set changes what `zizmor/unpinned-uses` reports);
- no request to GitHub is made unless `online: true` is set.

## 出典

- [README.md](../../README.md)
- [configs.ts](../../src/configs.ts)
- [configs.boundary.test.ts](../../src/configs.boundary.test.ts)
