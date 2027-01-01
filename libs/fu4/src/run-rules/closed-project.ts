import type { Project } from "#/config/index.ts";

const undeclared = (): Error =>
  new Error(
    "the rule reads context.project, so it must set meta.readsOtherFiles: true; fu4 remembers what other rules find until the file itself changes",
  );

/** @hime5 fu4.closed-project.closed */
export const CLOSED: Project = {
  get root(): string {
    throw undeclared();
  },
  exists: () => {
    throw undeclared();
  },
  read: () => {
    throw undeclared();
  },
  parse: () => {
    throw undeclared();
  },
};
