# GitHub Actions linter

Follow `mstyle`, a skill in the `mstyle` plugin of [masseater/agent-plugins](github:masseater/agent-plugins) that says which skills to load in each situation. The project settings of Claude Code enable that plugin and `mstyle-principles`, and `vp install` puts the other skills in `.agents/skills/`.

Each workspace has its own AGENTS.md describing it and the rules that apply only there. Read it before changing that workspace.

This repository holds a linter for GitHub Actions workflows and action files that runs from the `vite.config.ts` of a Vite+ repository, and the official rules it runs. [masseater/ecosystems](github:masseater/ecosystems), [masseater/vpa](github:masseater/vpa) and the other masseater repositories use it only through npm.

## Tech stack

The base stack is TypeScript 7, Effect, Vite+ and Rust.

## Commands

- `vp run verify` runs every check in this repository except the tests. The pre-push hook and the stop hook run it.
- `vp run ci` runs verify and every test. The `verify` workflow runs it on each push to main; tests do not run before a push.
- To run one test, run `vp test run <file>` in that package's directory.
- After a change, run `vp run -r test` at the repository root. It builds the native addon and runs only the suites whose inputs changed since their last run. `vp test run` at the root leaves out the packages that load the addon.
- Leave versions alone in a pull request. After each green `verify` run on main, the `release` workflow runs `msch publish dispatch`, which starts the `publish` workflow for every workspace whose version is not out yet and whose dependencies are out with no change since their release, and `msch publish propose`, which opens or updates the release pull request that raises the versions of the workspaces changed since their last release, by Conventional Commits. To publish one workspace by hand, dispatch `publish` on main with its directory under `libs/`.

## Rules

- A directory under `libs/` is named after its npm package, so `libs/<name>` is `@r_masseater/<name>`.
- The linter ships no rules. The official rules are written only with what the linter exports, the same as a repository's own rules.
- Build every check of the repository into msch. Do not create checks anywhere else.
