import type { RepoView } from "#/audit-workflows/audit.ts";
import type { SymbolicLocation } from "#/audit-workflows/finding-model.ts";

import { annotated, rootLocation, withKeys } from "./location.ts";

export const repoLocation = (repo: RepoView): SymbolicLocation =>
  annotated("this repo")(withKeys("repos", repo.index)(rootLocation("this pre-commit config")));

export const repoLocationWithGrip = (repo: RepoView): SymbolicLocation =>
  withKeys("repo")(repoLocation(repo));
