# @r_masseater/fu4

This workspace is the engine of the GitHub Actions linter, defined with `defineLinter` of vpa-lintframe. Rust (`native/core`) parses YAML and run scripts and encodes the trees into one buffer; TypeScript reads that buffer without copying it, and runs the rules that the settings load as plugins. Build the addon with `vp run native`; the tests depend on that task.

The engine ships no rules. Keep rule logic in the rules package and keep only parsing, the rule API and running rules here. The cache, the settings vocabulary, the files to check and the loading of Rust rules belong to vpa-lintframe; do not rebuild them here. The addon returns the time it took for each file, and `callAddon` in `src/parse-files` turns those times into spans under the caller's span, so the addon itself sends nothing.

`crate/` is the Rust crate that rules written in Rust depend on. Change the trees that `src/native-rules/documents.ts` writes and the types in `crate/src/lib.rs` together. `test-plugin/` is the Rust rule that the lint test loads.
