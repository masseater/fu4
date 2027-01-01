import type { CacheMode } from "@r_masseater/fu4-workflow-model/model";
import type { Option } from "effect";

export type LoE<Value> =
  | { readonly type: "expr"; readonly raw: string }
  | { readonly type: "literal"; readonly value: Value };

/** @hime5 fu4-zizmor-documents.common.env-value */
export type EnvValue =
  | { readonly type: "string"; readonly value: string }
  | { readonly type: "number"; readonly value: number }
  | { readonly type: "boolean"; readonly value: boolean };

/** @hime5 fu4-zizmor-documents.common.if */
export type If =
  | { readonly type: "bool"; readonly value: boolean }
  | { readonly type: "expr"; readonly raw: string };

/** @hime5 fu4-zizmor-documents.common.base-permission */
export type BasePermission = "default" | "read-all" | "write-all";

export type Permission = Exclude<CacheMode, "write-only">;

/** @hime5 fu4-zizmor-documents.common.permissions */
export type Permissions =
  | { readonly type: "base"; readonly base: BasePermission }
  | { readonly type: "explicit"; readonly permissions: ReadonlyMap<string, Permission> };

/** @hime5 fu4-zizmor-documents.common.repository-uses */
export interface RepositoryUses {
  readonly type: "repository";
  readonly raw: string;
  readonly owner: string;
  readonly repo: string;
  readonly slug: string;
  readonly subpath: Option.Option<string>;
  readonly gitRef: string;
}

/** @hime5 fu4-zizmor-documents.common.docker-uses */
export interface DockerUses {
  readonly type: "docker";
  readonly raw: string;
  readonly registry: Option.Option<string>;
  readonly image: string;
  readonly tag: Option.Option<string>;
  readonly hash: Option.Option<string>;
}

/** @hime5 fu4-zizmor-documents.common.local-uses */
export interface LocalUses {
  readonly type: "local";
  readonly raw: string;
}

/** @hime5 fu4-zizmor-documents.common.uses */
export type Uses = RepositoryUses | DockerUses | LocalUses;
