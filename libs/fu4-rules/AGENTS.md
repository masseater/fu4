# @r_masseater/fu4-rules

This workspace is the npm package of fu4's official rules. It puts the plugins together: `actionlint` from `@r_masseater/fu4-actionlint-rules`, `zizmor` from `@r_masseater/fu4-zizmor-audits` and `practices` from `src/practices`, and the functions that return configs for `extends`. Keep every rule off until a config turns it on. The private workspaces under `libs/` are bundled into this package, so list them in `devDependencies`, never in `dependencies`.

The rules return the same results as actionlint and zizmor, except where those tools pass over something without a word:

- A file that the audits cannot read, which zizmor skips, is reported by `actionlint/syntax-check`.
- The rules that look at steps check the steps of a composite `action.yml` too.

The conformance tests here run the plugins over the files of actionlint 1.7.12 in `src/fixtures/actionlint/`; `src/fixtures/actionlint/lint-calls.json` holds the workflows that actionlint's own Go tests pass to it. List a fixture that does not match in `src/fixtures/actionlint-known-failures.txt`, with the reason.

Do not edit the fixtures or expected results of any workspace by hand. Queries to GitHub are tested against a fake `fetch`, and must never reach GitHub from a test. A test that lints a `uses` pinned to a commit also sets its own `XDG_CACHE_HOME`, because the definitions are kept there.
