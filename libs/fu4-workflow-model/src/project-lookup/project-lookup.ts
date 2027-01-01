import type { Project } from "@r_masseater/fu4-rule-kit/engine";

type Lookup<Found> = (project: Project) => (spec: string) => Found;

export const projectLookup = <Found>(find: Lookup<Found>): Lookup<Found> => {
  const known = new WeakMap<Project, Map<string, Found>>();
  return (project) => (spec) =>
    known
      .getOrInsertComputed(project, () => new Map<string, Found>())
      .getOrInsertComputed(spec, find(project));
};
