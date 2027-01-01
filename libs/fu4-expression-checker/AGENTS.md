# @r_masseater/fu4-expression-checker

This workspace parses and type-checks expressions as actionlint does. `src/fixtures/actionlint/` holds the expressions that actionlint 1.7.12's own Go tests pass to it, with what it returned; the README there says how they were recorded. zizmor parses and evaluates expressions by other rules, which are in `@r_masseater/fu4-expression-tree`; do not merge the two.
