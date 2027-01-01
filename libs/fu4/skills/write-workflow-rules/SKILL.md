---
name: write-workflow-rules
description: Use when a team needs a GitHub Actions check of its own that actionlint and zizmor do not have, run by @r_masseater/fu4 next to the official rules of @r_masseater/fu4-rules - for example every job must set timeout-minutes, every action.yml must have a description, a run script must not pipe curl into a shell, or a setting must stay within the team's policy - and when such a rule has to be grouped in a plugin, turned on, given options, shared as a config or tested. Also use when a custom fu4 rule never reports, never runs on action.yml, Dependabot or pre-commit files, or is reported with "the rule stopped with an error and did not check the whole file". For setting up fu4 and tuning its official rules, use lint-github-workflows.
---

# write-workflow-rules

A fu4 rule is a plain object with `meta` and `check`, grouped in a plugin. A plugin does nothing until a config registers it under `plugins` and turns each of its rules on under `rules` as `<plugin>/<rule>`.

## 前提

- <skill:@r_masseater/fu4#lint-github-workflows>
- [config/types.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/config/types.ts)
- [fu4.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/fu4.ts)
- [run-rules/run.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/run-rules/run.ts)
- [lint.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/lint.boundary.test.ts)

## Setup

Write the plugin in its own module. `defineRule` and `definePlugin` come from `@r_masseater/fu4`; the workflow model and its helpers (`workflowRule`, `noop`, `actionOf`, `runOf`, `valueAt`, `pairsOf` and `keysOf`) come from `@r_masseater/fu4-rules/rules`.

```ts
// rules.ts
import { defineRule, definePlugin } from "@r_masseater/fu4";
import { noop, valueAt, workflowRule } from "@r_masseater/fu4-rules/rules";
import { Option, pipe } from "effect";

const jobTimeout = workflowRule({
  description: "Reports jobs without timeout-minutes",
  visitor: (fail) => ({
    ...noop(),
    jobPre: (job): void => {
      if (Option.isNone(Option.fromNullishOr(job.timeoutMinutes))) {
        fail(job.id, `job "${job.id.value}" does not set timeout-minutes`);
      }
    },
  }),
});

const actionDescription = defineRule({
  meta: { description: "Reports action.yml files without a description", kinds: ["action"] },
  check: (context) => {
    const described = pipe(
      Option.fromNullishOr(context.source.yaml),
      Option.flatMap(valueAt("description")),
      Option.isSome,
    );
    if (!described) {
      context.report({ message: "the action has no description", line: 1, column: 1 });
    }
  },
});

export const ci = definePlugin({
  rules: { "job-timeout": jobTimeout, "action-description": actionDescription },
});
```

Register it and turn its rules on in the `fu4` key, next to the official rules:

```ts
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";
// vite.config.ts
import { defineConfig } from "@r_masseater/vpa";

import { ci } from "./rules.ts";

export default defineConfig({
  fu4: {
    extends: [recommended()],
    plugins: { ci },
    rules: { "ci/job-timeout": "error", "ci/action-description": "error" },
  },
  run: { tasks: { fu4: fu4().task } },
});
```

`vp run fu4` then reports `job "test" does not set timeout-minutes` at `.github/workflows/ci.yml:10:3` with the rule `ci/job-timeout`.

## Core Patterns

### Check workflows through the parsed model

`workflowRule({ description, docs, visitor })` parses the workflow once and calls the visitor in order: `workflowPre(workflow)`, then for each job `jobPre(job)`, `step(step)` for each of its steps and `jobPost(job)`, then `workflowPost(workflow)`. Spread `noop()` and override only the callbacks you need. Every value of the model (`job.id`, `step.name`, `workflow.concurrency.cancelInProgress`, ...) carries its `line` and `column`, so pass it straight to `fail(position, message)`, and the finding marks that value. A workflow that does not parse is not visited; `actionlint/syntax-check` already reports it. The callback parameters of `visitor` carry the types of the model, so the editor lists the fields of `job` and `step`.

### Check action.yml, Dependabot and pre-commit files

`meta.kinds` lists the kinds of file a rule runs on, at least one of `"workflow"`, `"action"`, `"dependabot"` and `"pre-commit"`. A registered rule whose `kinds` are left out, empty or unknown fails the run before any file is read, with its id in the message. `context.kind` tells which one is being checked. `context.source.yaml` is the root node (a mapping for a normal file), or `undefined` when the file does not parse; walk it with `valueAt(key)`, `pairsOf` and `keysOf`. Lines and columns of the nodes and of the reports are 1-based. A column and the `length` of a report count UTF-16 units, as `positionOf` and JavaScript strings do.

### Look inside run scripts

`runOf(step)` and `actionOf(step)` return the step's `run` or `uses` part as an `Option`. `context.parseScript("bash" | "powershell", text)` returns a parsed source whose `syntax` is the tree-sitter tree of the script (`type`, `text`, `namedChildren`, ...).

```ts
import type { defineRule } from "@r_masseater/fu4";
import { noop, runOf, workflowRule } from "@r_masseater/fu4-rules/rules";
import { Option } from "effect";

type RuleContext = Parameters<Parameters<typeof defineRule>[0]["check"]>[0];
type SyntaxNode = NonNullable<RuleContext["source"]["syntax"]>;

const pipesCurl = (node: SyntaxNode): boolean =>
  (node.type === "pipeline" &&
    node.namedChildren.some((part) => part.text.startsWith("curl")) &&
    node.namedChildren.some((part) => /^(?:ba)?sh\b/u.test(part.text))) ||
  node.namedChildren.some(pipesCurl);

export const noCurlPipe = workflowRule({
  description: "Reports run scripts that pipe curl into a shell",
  visitor: (fail, context) => ({
    ...noop(),
    step: (step): void => {
      for (const exec of Option.toArray(runOf(step))) {
        const script =
          exec.run === undefined ? undefined : context.parseScript("bash", exec.run.value);
        if (exec.run !== undefined && script?.syntax !== undefined && pipesCurl(script.syntax)) {
          fail(exec.run, "pipes curl into a shell");
        }
      }
    },
  }),
});
```

The report lands on the `run:` value. A node's position inside the script is relative to the script text (`script.positionOf(node.start)`), not to the workflow file.

### Correct a finding automatically

Give `context.report` a `fix` when only one correction is right. `vp run fu4 --fix` writes it.

```ts
import { defineRule } from "@r_masseater/fu4";

const retired = "ubuntu-20.04";

export const currentRunner = defineRule({
  meta: { description: "Reports the retired runner image", kinds: ["workflow"] },
  check: (context) => {
    const start = context.source.text.indexOf(retired);
    if (start !== -1) {
      const before = context.source.text.slice(0, start).split("\n");
      context.report({
        message: "ubuntu-20.04 is retired",
        line: before.length,
        column: (before.at(-1) ?? "").length + 1,
        fix: { start, end: start + retired.length, text: "ubuntu-24.04" },
      });
    }
  },
});
```

`start` and `end` are offsets in `context.source.text`. Every YAML node has them, quotes included, so `{ start: node.start, end: node.end, text }` replaces a node. Leave `fix` out when the correction changes what the workflow does or is a choice between several.

### Take options and settings

A rule declares the options it takes beside `meta`, and reads the ones of its entry from `context.options`. `["error", { max: 30 }]` turns this one on:

```ts
import { defineRule } from "@r_masseater/fu4";
import { Schema } from "effect";

export const shortWorkflow = defineRule({
  meta: { description: "A workflow stays under a number of lines", kinds: ["workflow"] },
  options: Schema.Struct({ max: Schema.Number }),
  check: ({ options, report, source }) => {
    const { max }: { readonly max: number } = options;
    if (source.lines.length > max) {
      report({ message: `the workflow has more than ${String(max)} lines`, line: 1, column: 1 });
    }
  },
});
```

A name that the rule does not declare, a missing one or a value of another type fails the run before any file is read, and a rule without `options` takes none. Write `Schema.optionalKey` for an option that can be left out; with such options only, a plain `"error"` turns the rule on.

`context.settings` is the `settings` record of the key, where the layers of `extends` are merged key by key and a later list replaces an earlier one; read your plugin's own entry, such as `context.settings["ci"]`. An entry whose name is not a key of `plugins` fails the run.

A rule that can report nothing until a setting is written says so in `needs`. It gets the merged settings, and when it returns a text, the run fails before any file is read with the id of the rule and that text:

```ts
import { defineRule } from "@r_masseater/fu4";
import { Option } from "effect";

export const header = defineRule({
  meta: { description: "Every workflow starts with the header of the team", kinds: ["workflow"] },
  needs: ({ ci }) =>
    Option.liftPredicate('settings: { ci: "# <header>" }', () => typeof ci !== "string"),
  check: ({ report, settings: { ci }, source }) => {
    if (typeof ci === "string" && !source.text.startsWith(ci)) {
      report({ message: "the workflow does not start with the header", line: 1, column: 1 });
    }
  },
});
```

### Look at other files

`context.project` reads the rest of the repository from its root: `exists(path)`, `read(path)` for the text and `parse(path)` for the trees. `context.parseYaml(text)` gives the same trees for a text that is not a file of the repository, such as one the rule fetched. A rule that uses `context.project`, the network or the environment sets `meta.readsOtherFiles: true`. fu4 remembers what a rule found until the file itself changes, and only a rule with that flag runs again when something else may have changed.

```ts
import { defineRule } from "@r_masseater/fu4";

export const documentedWorkflow = defineRule({
  meta: {
    description: "The runbook names every workflow",
    kinds: ["workflow"],
    readsOtherFiles: true,
  },
  check: (context) => {
    const runbook = context.project.read("docs/runbook.md");
    if (runbook._tag === "Some" && !runbook.value.includes(context.filename)) {
      context.report({
        message: "docs/runbook.md does not name this workflow",
        line: 1,
        column: 1,
      });
    }
  },
});
```

### Share the plugin as a config

To let other repositories turn everything on at once, export a function that returns a config, as `recommended()` does, and let them put it in `extends`:

```ts
import type { fu4 } from "@r_masseater/fu4";

import { ci } from "./rules.ts";

type Fu4Config = ReturnType<typeof fu4>["settings"]["Type"];

export const ciRules = (): Fu4Config => ({
  plugins: { ci },
  rules: { "ci/job-timeout": "error", "ci/action-description": "error" },
});
```

### Write a rule in Rust

A rule that is too heavy for TypeScript can be a Rust crate that builds to a `cdylib`. Depend on the `fu4` crate of this repository at the tag of the `@r_masseater/fu4` version you use, and implement `Rule` with `type Read = Documents` and `type Options`, the serde type of the rule's options or `NoOptions`; `Documents` holds, for each linted file, its path, its kind, its parse errors, the YAML tree and the syntax tree. Rust rules do not see the trees of `run` scripts.

```toml
[lib]
crate-type = ["cdylib"]

[dependencies]
fu4 = { git = "https://github.com/masseater/fu4", tag = "fu4-v<version>" }
```

```rust
use fu4::{Context, Documents, Finding, InputKind, NoOptions, Refused, Rule, plugin};

pub struct WorkflowName;

impl Rule for WorkflowName {
    type Read = Documents;
    type Options = NoOptions;
    const NAME: &'static str = "workflow-name";
    const DESCRIPTION: &'static str = "A workflow sets its name";

    fn check(&self, context: &mut Context<'_, Self>) -> Result<(), Refused> {
        for document in &context.read().documents {
            let is_unnamed = document.yaml.as_ref().is_some_and(|yaml| {
                yaml.children.iter().step_by(2).all(|key| key.value != "name")
            });
            if document.kind == InputKind::Workflow && is_unnamed {
                context.report(Finding {
                    file: document.path.clone(),
                    line: Some(1),
                    column: Some(1),
                    message: "the workflow has no name".to_owned(),
                    ..Finding::default()
                });
            }
        }
        Ok(())
    }
}

plugin!(WorkflowName);
```

`check` returns `Err(Refused::new(message))` for an input it cannot judge, and the run stops with the rule's id and that message.

Load the crate with `nativePlugin(import.meta.url)` from `@r_masseater/fu4` in a module that sits next to its `Cargo.toml`, register it under `plugins` and turn the rule on as `<plugin>/workflow-name`. The first run builds the crate with Cargo.

### Test a rule

`lintFiles`, which every linter of the frame shares, writes the given files into a temporary Git repository, runs the linter on it and gives the findings, as an Effect that needs Node.js services. The path decides the input kind, as in a real repository.

```ts
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { ci } from "./rules.ts";

test("reports a job without timeout-minutes", async () => {
  const found = await Effect.runPromise(
    lintFiles(fu4(), {
      files: {
        ".github/workflows/ci.yml":
          "on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n",
      },
      settings: { plugins: { ci }, rules: { "ci/job-timeout": "error" } },
    }).pipe(Effect.provide(nodeServices)),
  );
  expect(found.map(({ rule, line, column }) => `${rule}:${line}:${column}`)).toStrictEqual([
    "ci/job-timeout:3:3",
  ]);
});
```

## Common Mistakes

### HIGH: registering the plugin without turning its rules on

`plugins: { ci }` alone runs nothing: unlike `recommended()`, a plugin turns no rule on. Each rule needs `"ci/<rule>": "error"` in `rules`, spelled with the plugin's key in `plugins`. A misspelled id fails the run before any file is read, with the id in the message.

### HIGH: throwing from `check`

An exception or a failed Effect in `check` becomes a finding of that rule at 1:1, `the rule stopped with an error and did not check the whole file: <error>`. What the rule reported before stays, the other rules go on, and the lint fails. Treat `context.source.yaml === undefined`, a missing key or an unexpected shape as "nothing to report", and use `context.report` for findings. Source: `runRule` in [run.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/run-rules/run.ts) and the `crashes` test in [lint.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/lint.boundary.test.ts).

### HIGH: using `context.project` without `readsOtherFiles`

The first use stops the rule for that file, and the finding at 1:1 names the missing `meta.readsOtherFiles: true`. A rule that reads a file with `node:fs`, calls the network or looks at the environment is not caught: without the flag its findings stay as they were until the linted file changes. Source: `projectFor` in [run.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/run-rules/run.ts) and [lint.boundary.test.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/lint.boundary.test.ts).

### HIGH: carrying something from one file to the next

A rule that reports a problem "only once" with a variable outside `check` reports it for a different file on every run, because the files linted together change with the arguments and with what fu4 remembers. Report for each file as if it were the only one. To keep something while the rules look at one file, key a `WeakMap` by `context.project`, which is a new object for every file.

### MEDIUM: importing the workflow helpers from the linter

`workflowRule`, `noop`, `runOf`, `actionOf`, `valueAt`, `pairsOf` and `keysOf` are exported by `@r_masseater/fu4-rules/rules`, not by `@r_masseater/fu4`; the linter does not have them, and loading the config fails with `SyntaxError: … does not provide an export named 'workflowRule'`. Source: [index.ts](https://github.com/masseater/fu4/blob/86d9594955ed4cc0718f0104d043cde10fc370e8/libs/fu4/src/index.ts).

## Completion

Run `vp run fu4` on a file that breaks each rule and on one that does not. Each rule must report on the first at the expected `line:column` with its `<plugin>/<rule>` id, report nothing on the second, and the findings of the official rules must still appear. If a rule reports nothing anywhere, check its id in `rules` and its `kinds` before its logic.
