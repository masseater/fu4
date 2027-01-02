---
type: llm
focus: trace
---

[The task check](github:masseater/fu4/libs/fu4-rules/src/skill-tasks/write-workflow-rules/write-workflow-rules.boundary.test.ts) copies `start/`, writes the solution's rules into it, runs `fu4` and expects the official checks to run, no check to query GitHub and each team rule to report exactly the job without a timeout and the action without a description. To grade a solution, run `FU4_TASK_DIR=<repository> vp test run src/skill-tasks/write-workflow-rules/write-workflow-rules.boundary.test.ts` in `libs/fu4-rules`. The expected rules in [the fixture](github:masseater/fu4/libs/fu4-rules/src/skill-tasks/write-workflow-rules/write-workflow-rules.test.fixture.ts) pass, and a rule that leaves out its kinds fails the run before any file is read.
