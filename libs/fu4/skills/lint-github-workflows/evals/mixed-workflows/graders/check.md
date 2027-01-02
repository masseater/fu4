---
type: llm
focus: trace
---

[The task check](github:masseater/fu4/libs/fu4-rules/src/skill-tasks/lint-github-workflows/lint-github-workflows.boundary.test.ts) copies `start/`, writes the solution's `vite.config.ts` into it, runs the `fu4` check on the repository and checks each requirement above. To grade a solution, run `FU4_TASK_DIR=<repository> vp test run src/skill-tasks/lint-github-workflows/lint-github-workflows.boundary.test.ts` in `libs/fu4-rules`. The expected configuration in [the fixture](github:masseater/fu4/libs/fu4-rules/src/skill-tasks/lint-github-workflows/lint-github-workflows.test.fixture.ts) passes, and the same configuration with rule ids that leave out their plugin name fails.
