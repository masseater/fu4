# @r_masseater/fu4-upstream-cases

Only tests import this workspace. `src/cases/fixtures/units.json` holds what the unit tests in zizmor 1.34.0's own crate pass and get back; the README there says how they were recorded. `src/actionlint-output/` compares what fu4 reports with the lines that actionlint prints or its `.out` files match. `src/skill-tasks/` builds the repository of a skill's task and lints it. `src/passing-time/` moves the test clock while a test waits.
