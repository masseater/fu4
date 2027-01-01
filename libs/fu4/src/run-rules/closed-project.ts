import type { Project } from "#/config/index.ts";

const refuse = (): never => {
  throw new Error(
    "the rule reads context.project, so it must set meta.readsOtherFiles: true; fu4 remembers what other rules find until the file itself changes",
  );
};

/** @hime5 fu4.closed-project.closed */
export const CLOSED: Project = {
  get root(): string {
    return refuse();
  },
  exists: refuse,
  read: refuse,
  parse: refuse,
};
