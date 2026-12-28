---
name: configure-official-rules
description: Use when the official rules of @r_masseater/fu4-rules (actionlint's checks, zizmor's audits and the practices) must be chosen or given options in the fu4 key of vite.config.ts - one plugin instead of recommended(), actionlint's self-hosted runner labels or configuration variables, zizmor's unpinned-uses policies or forbidden actions, or the audits that query GitHub. Also use when a run fails with invalid zizmor settings, invalid actionlint settings, invalid rule options, 設定が足りず (a rule lacks the setting it needs), "cannot ask GitHub about ..." or "cannot read what ... declares", when a run script is reported as one that cannot be read as bash, or when an option set on one config seems ignored. To set up fu4 itself, use lint-github-workflows in @r_masseater/fu4.
---

# configure-official-rules

`@r_masseater/fu4-rules` returns configs for the `extends` of the `fu4` key. `recommended()` turns on the rules of the three plugins; `actionlint()`, `zizmor()` and `practices()` return one plugin each, so a repository can extend only the ones it wants. Rule ids are `actionlint/<rule>`, `zizmor/<audit>` and `practices/<rule>`.

An audit that is on reports everything it finds, as zizmor does with `--persona auditor`. `recommended()` and `zizmor()` leave out the audits that could report nothing with the options given, and one that asks for comments:

- `zizmor/impostor-commit`, `zizmor/known-vulnerable-actions`, `zizmor/ref-confusion`, `zizmor/ref-version-mismatch` and `zizmor/stale-action-refs` query GitHub. `online: true` turns them on.
- `zizmor/forbidden-uses` needs to know what is forbidden. An `allow` or `deny` list in its `config` turns it on.
- `zizmor/undocumented-permissions` asks for a comment next to each permission. Its id in `rules` turns it on.

## Core Patterns

### Pass options to actionlint's checks and zizmor's audits

`recommended({ actionlint, zizmor })` takes the options of both plugins, and `actionlint()` and `zizmor()` take their own. `actionlint` takes `self-hosted-runner` and `config-variables` as actionlint's `actionlint.yaml` writes them. `zizmor` takes `online` and `rules`, where `rules.<audit>.config` is the `config` of that audit in zizmor's config file. The audits that take one are `dependabot-cooldown`, `forbidden-uses`, `known-vulnerable-actions`, `secrets-outside-env`, `self-hosted-runner` and `unpinned-uses`.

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
          rules: {
            "unpinned-uses": { config: { policies: { "actions/*": "ref-pin", "*": "hash-pin" } } },
            "forbidden-uses": { config: { deny: ["tj-actions/*"] } },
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

The five audits that query GitHub run only with `online: true`, as in `recommended({ zizmor: { online: true } })` or `zizmor({ online: true })`, and read a token from `ZIZMOR_GITHUB_TOKEN`, `GH_TOKEN` or `GITHUB_TOKEN`, in that order. Without a token, or when GitHub refuses or cannot be reached, the run fails with `cannot ask GitHub about <uses>` and what happened, so a run that passes has asked about every action.

Their findings are never remembered between runs, but Vite Task answers from its own cache while no file changes, so a task that runs them needs `cache: false`: `fu4: { ...fu4().task, cache: false }`. Commits found reachable are cached in `node_modules/.cache/fu4/zizmor-reachable-commits.txt`, so a commit that a later force push leaves without a branch or tag is reported only after that file is deleted.

### Check the calls of actions pinned to a commit

`actionlint/action`, `actionlint/expression` and `actionlint/workflow-call` compare a `uses` pinned to a full commit SHA with the `action.yml` or the reusable workflow of that commit, and report an input that it does not declare, a required input that is left out and an output that it does not have. A `uses` with a tag, such as `actions/checkout@v6`, is compared with the definitions that ship with the rules, and one that starts with `./` or `$/` with the file in the repository.

The first run that sees a commit fetches the file from GitHub and keeps it in `~/.cache/fu4`, or in `$XDG_CACHE_HOME/fu4` when the process has that variable, so later runs need no network. When the file cannot be read, the run fails with `cannot read what <uses> declares` and the reason. Look for one of these:

- The repository is private. A public one is read without a token, and a private one needs a token that may read it, in one of the variables above.
- The number is not that of a commit but of an annotated tag. Pin the commit that `git rev-parse <tag>^{commit}` prints.
- The task does not get the token or the settings of the proxy, because Vite Task gives a cached task only a few environment variables. Name the ones it needs: `fu4: { ...fu4().task, cache: { untrackedEnv: ["GH_TOKEN", "HTTPS_PROXY", "NODE_USE_ENV_PROXY"] } }`.

### Extend one plugin

`extends: [zizmor(), practices()]` runs the audits and the practices without actionlint's checks. `zizmor()` turns on `actionlint/syntax-check` too, because that rule reports the files that the audits cannot read; without it, such a file would pass without having been checked.

## Common Mistakes

### HIGH: copying `ignore`, `disable` or a persona from a zizmor config

`zizmor({ rules: { "template-injection": { ignore: ["ci.yml:12"] } } })` fails the run with `invalid zizmor settings`, and so do `disable`, `persona` and the severity and confidence filters. A `# zizmor: ignore[...]` comment hides nothing. Turn the rule off in the `rules` of the key, or in `overrides` for one file:

```ts
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";
import { defineConfig } from "@r_masseater/vpa";

export default defineConfig({
  fu4: {
    extends: [recommended()],
    overrides: [
      { files: [".github/workflows/ci.yml"], rules: { "zizmor/template-injection": "off" } },
    ],
  },
  run: { tasks: { fu4: fu4().task } },
});
```

### MEDIUM: turning an audit on without the option it needs

`rules: { "zizmor/impostor-commit": "error" }` without `online: true`, or `"zizmor/forbidden-uses": "error"` without a list, fails the run before any file is read, with `設定が足りず、何も報告できないルールがある` and the setting to write.

### MEDIUM: giving `online: true` or the list of forbidden actions in a later layer

`extends: [recommended()], settings: { zizmor: { online: true } }` leaves the five audits off, because `recommended()` chooses the audits from the options it is given. Pass the option to the function.

### MEDIUM: a list written again in a later layer

`extends: [shared, actionlint({ "self-hosted-runner": { labels: ["gpu"] } })]` accepts only `gpu`, whatever labels `shared` accepts, because the later list replaces the earlier one. Write every label in the later list.

### MEDIUM: an option that the plugin does not take

A misspelled option (`onlin`), a value outside the options (`online: "yes"`) and a `config` for an audit that takes none do not get ignored: the first rule of the plugin fails the whole run with `fu4 rule <plugin>/<rule> failed on <file>: ... invalid <plugin> settings`. An entry of `settings` whose name is not a key of `plugins` (`zizmro`) fails it with `fu4: settings の名前が plugins に無い`. Fix what the message names.

### MEDIUM: options on a rule entry

`rules: { "zizmor/unpinned-uses": ["error", { policies: { "*": "ref-pin" } }] }` fails the run with `invalid rule options`, because no official rule takes options of its own. Pass them to the function of the plugin, as in `zizmor({ rules: { "unpinned-uses": { config: { policies: { "*": "ref-pin" } } } } })`. `practices` takes none.

### MEDIUM: turning `actionlint/shellcheck` off for a script that it cannot read

`this script cannot be read as bash` has one of two causes:

- The script is broken, such as an `if` without its `fi`. `bash -n` refuses it too.
- The script is for another shell. A step without `shell` is read as bash unless `defaults` or a `windows-...` label in `runs-on` says otherwise, and an expression or a label of the team's own does not. Write `shell: pwsh` on the step.

### MEDIUM: expecting shellcheck's findings after a statement that the parser misreads

A script that `bash -n` accepts is never reported as unreadable. When the parser that looks for shellcheck's findings misreads one of its statements, though, `actionlint/shellcheck` reports only what comes before that statement, and no unused variables. Write the statement in the other form, which bash reads the same way:

| Misread                        | Read                           |
| ------------------------------ | ------------------------------ |
| `$((10#$n))`                   | `$((10#${n}))`                 |
| `${text//'/'/'_'}`             | `${text//\//_}`                |
| `grep a >/dev/null <<<"$text"` | `grep a <<<"$text" >/dev/null` |
| `sed s/.$//`                   | `sed 's/.$//'`                 |

## Completion

Run `vp run fu4` and check that:

- a file that breaks one of the rules you configured is reported with the options applied (a label you accepted is not reported, a policy you set changes what `zizmor/unpinned-uses` reports);
- the last line of the output counts the audits that an option turned on: five more rules with `online: true`, one more with a list for `forbidden-uses`.

## 出典

- [README.md](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4-rules/README.md)
- [configs.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4-rules/src/configs.ts)
- [configs.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4-rules/src/configs.boundary.test.ts)
- [zizmor-online.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4-rules/src/zizmor-online.boundary.test.ts)
- [pinned-commits.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4-rules/src/pinned-commits.boundary.test.ts)
- [unreadable-scripts.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4-rules/src/unreadable-scripts.boundary.test.ts)
