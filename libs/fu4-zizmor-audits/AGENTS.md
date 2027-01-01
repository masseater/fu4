# @r_masseater/fu4-zizmor-audits

This workspace is the `zizmor` plugin. The audits always report what zizmor reports with `--persona auditor`, no option or comment hides a finding, and an audit that gets no answer from GitHub fails the run. `zizmor/known-vulnerable-actions` compares the version with the affected ranges itself.

`src/fixtures/expected.json` holds what zizmor 1.33.1 returned for `src/fixtures/inputs/` with `--offline --persona auditor`. `src/fixtures/zizmor-tests/` holds zizmor 1.33.1's own integration tests as they are; the test reads each invocation, with the findings and the diffs of the fixes in its snapshot, and runs it against the same inputs. List one that does not match in `src/fixtures/zizmor-tests-known-failures.txt`, with the reason.
