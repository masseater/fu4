---
type: llm
focus: trace
---

[The task check](github:masseater/fu4/libs/fu4-rules/src/skill-tasks/configure-official-rules/configure-official-rules.boundary.test.ts) copies `start/`, writes the solution's `vite.config.ts` into it, runs the `fu4` check on the repository and checks each requirement above. To grade a solution, run `FU4_TASK_DIR=<repository> vp test run src/skill-tasks/configure-official-rules/configure-official-rules.boundary.test.ts` in the package directory. The expected configuration in [the fixture](github:masseater/fu4/libs/fu4-rules/src/skill-tasks/configure-official-rules/configure-official-rules.test.fixture.ts) passes, and so do the same options given to separate `actionlint()` and `zizmor()` configs. The same options followed by an `actionlint()` with another variable fail, because the later list replaces the earlier one. The check runs with a token in the environment and counts the queries to GitHub.
