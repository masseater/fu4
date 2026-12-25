---
name: configure-official-rules
description: Use when the official rules of @r_masseater/fu4-rules (actionlint's checks, zizmor's audits and the practices) must be chosen or given options in the fu4 key of vite.config.ts - one plugin instead of recommended(), actionlint's self-hosted runner labels or configuration variables, zizmor's concerns, persona, severity and confidence filters, its unpinned-uses policies, the audits that query GitHub turned on, or when a run fails with invalid zizmor settings, invalid actionlint settings or invalid rule options, or an option set on one config seems ignored. To set up fu4 itself, use lint-github-workflows in @r_masseater/fu4.
---

# configure-official-rules

`@r_masseater/fu4-rules` returns configs for the `extends` of the `fu4` key. `recommended()` turns on every rule of the three plugins; `actionlint()`, `zizmor()` and `practices()` return one plugin each, so a repository can extend only the ones it wants. Rule ids are `actionlint/<rule>`, `zizmor/<audit>` and `practices/<rule>`.

## Core Patterns

### Pass options to actionlint's checks and zizmor's audits

The functions of `@r_masseater/fu4-rules` take the options. `recommended({ actionlint, zizmor })` takes both, and `actionlint()`, `zizmor()` and `practices()` return one plugin each. `actionlint` takes `self-hosted-runner` and `config-variables` as actionlint's `actionlint.yaml` writes them; `zizmor` takes `concerns`, `persona`, `minSeverity`, `minConfidence`, `online`, `githubHost` and the `rules` section of zizmor's config file.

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

### Turn on the audits that query GitHub

The audits that query GitHub (such as `zizmor/impostor-commit`, `zizmor/stale-action-refs` and `zizmor/known-vulnerable-actions`) run only with `online: true`, as in `recommended({ zizmor: { online: true } })` or `zizmor({ online: true })`, and read a token from `ZIZMOR_GITHUB_TOKEN`, `GH_TOKEN` or `GITHUB_TOKEN`, in that order. They are skipped without one, and a failed query is only logged as a warning. Their findings are never remembered between runs, but Vite Task answers from its own cache while no file changes, so a task that runs them needs `cache: false`: `fu4: { ...fu4().task, cache: false }`. Commits found reachable are cached in `node_modules/.cache/fu4/zizmor-reachable-commits.txt`, so a commit that a later force push leaves without a branch or tag is reported only after that file is deleted.

### Extend one plugin

`extends: [zizmor(), practices()]` runs the audits and the practices without actionlint's checks. `zizmor({ concerns: ["references"] })` turns on only the audits of one concern.

## Common Mistakes

### MEDIUM: a list written again in a later layer

`extends: [shared, actionlint({ "self-hosted-runner": { labels: ["gpu"] } })]` accepts only `gpu`, whatever labels `shared` accepts, because the later list replaces the earlier one. Write every label in the later list.

### MEDIUM: an option that the plugin does not take

A misspelled option (`persnoa`), a value outside the options (`persona: "strict"`) and a `config` for an audit that takes none do not get ignored: the first rule of the plugin fails the whole run with `fu4 rule <plugin>/<rule> failed on <file>: ... invalid <plugin> settings`. An entry of `settings` whose name is not a key of `plugins` (`zizmro`) fails it with `fu4: settings の名前が plugins に無い`. Fix what the message names.

### MEDIUM: options on a rule entry

`rules: { "zizmor/unpinned-uses": ["error", { policies: { "*": "ref-pin" } }] }` fails the run with `invalid rule options`, because no official rule takes options of its own. Pass them to the function of the plugin, as in `zizmor({ rules: { "unpinned-uses": { config: { policies: { "*": "ref-pin" } } } } })`. `practices` takes none.

## Completion

Run `vp run fu4` and check that:

- a file that breaks one of the rules you configured is reported with the options applied (a label you accepted is not reported, a policy you set changes what `zizmor/unpinned-uses` reports);
- no request to GitHub is made unless `online: true` is set.

## 出典

- [README.md](../../README.md)
- [configs.ts](../../src/configs.ts)
- [configs.boundary.test.ts](../../src/configs.boundary.test.ts)
