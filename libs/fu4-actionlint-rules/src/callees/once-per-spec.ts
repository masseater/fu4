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
