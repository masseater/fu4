import type { PreCommitConfigInput } from "@r_masseater/fu4-zizmor-documents/input";
import type { RepoModel } from "@r_masseater/fu4-zizmor-documents/pre-commit";

import { annotated, keyOnly, rootLocation, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

/** @hime5 fu4-zizmor-audits.views.repo-view */
export interface RepoView {
  readonly index: number;
  readonly model: RepoModel;
  readonly input: PreCommitConfigInput;
}

export const repoLocation = (repo: RepoView): SymbolicLocation =>
  annotated("this repo")(withKeys("repos", repo.index)(rootLocation("this pre-commit config")));

export const repoLocationWithGrip = (repo: RepoView): SymbolicLocation =>
  keyOnly(withKeys("repo")(repoLocation(repo)));
