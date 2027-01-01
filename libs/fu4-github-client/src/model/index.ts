import type { Option } from "effect";

import type { GitHubEffect } from "#/github/index.ts";

/** @hime5 fu4-github-client.model.named-ref */
export interface NamedRef {
  readonly name: string;
  readonly commit: string;
}

/** @hime5 fu4-github-client.model.repo-refs */
export interface RepoRefs {
  readonly branches: readonly NamedRef[];
  readonly tags: readonly NamedRef[];
}

/** @hime5 fu4-github-client.model.resolved-ref */
export interface ResolvedRef extends NamedRef {
  readonly kind: "branch" | "tag";
}

/** @hime5 fu4-github-client.model.advisory */
export interface Advisory {
  readonly id: string;
  readonly severity: string;
}

/** @hime5 fu4-github-client.model.git-hub-client */
export interface GitHubClient {
  readonly refs: (slug: string) => GitHubEffect<RepoRefs>;
  readonly exists: (slug: string) => GitHubEffect<boolean>;
  readonly advisories: (slug: string) => (version: string) => GitHubEffect<readonly Advisory[]>;
  readonly isImpostor: (slug: string) => (sha: string) => GitHubEffect<boolean>;
}

export type Lookup<Value> = (spec: string) => Option.Option<Value>;
