# @r_masseater/fu4-github-data

This workspace holds the JSON that the official rules read, in `src/github` and `src/zizmor`. `vp run generate-data` writes it from GitHub's docs and schemas and from the zizmor repository; do not edit it by hand. Import each file by its path, because the declarations of the published package cannot be built from JSON that an index re-exports.

The keys that a workflow may use come from GitHub's own schema (`src/github/keys.json`), so keys newer than actionlint pass, and the steps under `parallel` are checked like the others.

`src/action-metadata` and `src/availability` hold the types that the generated data shares with the code that reads it.
