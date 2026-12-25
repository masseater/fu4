# Configure the official rules for one repository

`start/` is a repository with one workflow, `start/.github/workflows/ci.yml`, and `@r_masseater/fu4` and `@r_masseater/fu4-rules` installed. Write `start/vite.config.ts` so that `fu4`, run in `start/`, checks it like this:

- Run actionlint's checks and zizmor's audits.
- The job runs on a self-hosted runner labelled `gpu`. That label is real and must not be reported.
- Actions of `actions/*` may be pinned by a tag such as `actions/checkout@v4`, while every other action must be pinned by a commit hash, so `ci-tools/setup@v1` is still reported as unpinned.
- The other zizmor audits keep running, so the untrusted expression in the `run` step is still reported.
- No audit may query GitHub.

Write only `start/vite.config.ts`. The check runs with `FU4_TASK_DIR` set to the repository.

## Check

[The task check](../../../src/skill-tasks/configure-official-rules/configure-official-rules.boundary.test.ts) copies `start/`, writes the solution's `vite.config.ts` into it, runs the `fu4` check on the repository and checks each requirement above. To grade a solution, run `FU4_TASK_DIR=<repository> vp test run src/skill-tasks/configure-official-rules/configure-official-rules.boundary.test.ts` in the package directory. The expected configuration in [the fixture](../../../src/skill-tasks/configure-official-rules/configure-official-rules.test.fixture.ts) passes, and so do the same options given to separate `actionlint()` and `zizmor()` configs. The same options followed by an `actionlint()` with another label fail, because the later list replaces the earlier one. The check runs with a token in the environment and counts the queries to GitHub.
