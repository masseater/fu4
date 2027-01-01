# @r_masseater/fu4-bash-checks

This workspace reports what shellcheck reports in the bash of a `run` script. Of shellcheck's codes it reports those in `src/codes/index.ts`, and it does not read `# shellcheck disable=`.

unbash decides whether bash can read a script, because tree-sitter misreads some scripts that bash accepts; in such a script the checks report only what comes before the misread statement.

`src/fixtures/shellcheck/` holds what shellcheck 0.12.0 returned when run as actionlint runs it. `src/fixtures/shellcheck-upstream/` holds scripts from ShellCheck's own unit tests, which stay under ShellCheck's GPL-3.0 and out of the published package.
