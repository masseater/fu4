import type { Lookup } from "@r_masseater/fu4-github-client/model";
import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";

/** @hime5 fu4-actionlint-rules.callees.once-per-spec */
export type OncePerSpec = (spec: string) => (report: () => void) => void;

export const oncePerSpec = (): OncePerSpec => {
  const reported = new Set<string>();
  return (spec) => (report) => {
    if (!reported.has(spec)) {
      reported.add(spec);
      report();
    }
  };
};

/** @hime5 fu4-actionlint-rules.callees.callee-env */
export interface CalleeEnv<Metadata> {
  readonly fail: Fail;
  readonly project: Project;
  readonly once: OncePerSpec;
  readonly remote: Lookup<Metadata>;
}
