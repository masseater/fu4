# @r_masseater/fu4-zizmor-documents

This workspace decodes workflows, actions, Dependabot and pre-commit files as strictly as zizmor's Rust types do. actionlint accepts other files, so its decoding stays in `@r_masseater/fu4-workflow-model`.

`src/yamlpath` finds the nodes and comments at a route through a document, as zizmor's `yamlpath` crate does.

The decoders in `src/decoding` and `src/field-decoding` are closed to other workspaces with `null` in `exports`; other workspaces read the models they return.
