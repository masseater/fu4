# @r_masseater/fu4

This workspace is the engine of the GitHub Actions linter, defined with `defineLinter` of vpa-lintframe. [Blood](https://github.com/anomalyco/blood) (`native/blood`) parses YAML and run scripts and encodes the trees into one buffer; TypeScript reads that buffer without copying it, and runs the rules that the settings load as plugins. Build the addon with `vp run native`; the tests depend on that task. `native/core` and `native/node` hold the same parser in Rust, and the Windows addon is built from them, because `build-addon` cannot start Blood there. The Blood version shows how fast the parser can be, and a rewritten Rust version will replace it, so change both when the output changes.

The engine ships no rules. Keep rule logic in the rules package and keep only parsing, the rule API and running rules here. The cache, the settings vocabulary, the files to check and the loading of Rust rules belong to vpa-lintframe; do not rebuild them here. The addon returns the time it took for each file, and `src/parsed-files.ts` turns those times into spans under the caller's span, so the addon itself sends nothing.

`crate/` is the Rust crate that rules written in Rust depend on. Change the trees that `src/native-read.ts` writes and the types in `crate/src/lib.rs` together. `test-plugin/` is the Rust rule that the lint test loads.
