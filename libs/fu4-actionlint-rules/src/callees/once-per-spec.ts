import type { Lookup } from "@r_masseater/fu4-github-client/lookups";
import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";

/** @hime5 fu4-actionlint-rules.callees.once-per-spec */
export type OncePerSpec = (spec: string) => (find: () => readonly Finding[]) => readonly Finding[];

export const oncePerSpec = (): OncePerSpec => {
  const reported = new Set<string>();
  return (spec) => (find) => {
    if (reported.has(spec)) {
      return [];
    }
    reported.add(spec);
    return find();
  };
};

export interface CalleeEnv<Metadata> {
  readonly project: Project;
  readonly once: OncePerSpec;
  readonly remote: Lookup<Metadata>;
}
