# @r_masseater/fu4-rule-kit

This workspace holds what rules of both actionlint and zizmor read a file with. Apart from tests and the tests-only `@r_masseater/fu4-upstream-cases`, it is the only workspace that imports `@r_masseater/fu4`: everywhere else, import the engine's types and functions from `@r_masseater/fu4-rule-kit/engine`. Keep what only one of the two tools does out of here.
