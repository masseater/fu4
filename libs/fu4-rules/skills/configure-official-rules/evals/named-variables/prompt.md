`start/` is a repository with one workflow, `start/.github/workflows/ci.yml`, and `@r_masseater/fu4` and `@r_masseater/fu4-rules` installed. Write `start/vite.config.ts` so that `fu4`, run in `start/`, checks it like this:

- Run actionlint's checks and zizmor's audits.
- The repository has two configuration variables, `DEPLOY_ENV` and `REGION`. Report any other name, such as the misspelled `vars.REGON`, and do not report `vars.DEPLOY_ENV`.
- Nobody may use the actions of `ci-tools`. Report `ci-tools/setup@v1` as forbidden, and no action of another owner.
- The other zizmor audits keep running, so the untrusted expression in the `run` step is still reported.
- No audit may query GitHub.

Write only `start/vite.config.ts`. The check runs with `FU4_TASK_DIR` set to the repository.
