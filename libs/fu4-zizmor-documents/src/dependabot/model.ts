import type { Option } from "effect";

/** @hime5 fu4-zizmor-documents.dependabot.package-ecosystem-by-name */
export const ECOSYSTEM = {
  apm: "apm",
  bazel: "bazel",
  bun: "bun",
  bundler: "bundler",
  cargo: "cargo",
  composer: "composer",
  conda: "conda",
  deno: "deno",
  devcontainers: "devcontainers",
  docker: "docker",
  dockerCompose: "docker-compose",
  dotnetSdk: "dotnet-sdk",
  helm: "helm",
  julia: "julia",
  elm: "elm",
  gitsubmodule: "gitsubmodule",
  githubActions: "github-actions",
  gomod: "gomod",
  gradle: "gradle",
  maven: "maven",
  mix: "mix",
  nix: "nix",
  npm: "npm",
  nuget: "nuget",
  opentofu: "opentofu",
  pip: "pip",
  preCommit: "pre-commit",
  pub: "pub",
  rustToolchain: "rust-toolchain",
  sbt: "sbt",
  swift: "swift",
  terraform: "terraform",
  uv: "uv",
  vcpkg: "vcpkg",
} as const;

/** @hime5 fu4-zizmor-documents.dependabot.update-key-by-name */
export const DEPENDABOT_KEY = {
  allow: "allow",
  milestone: "milestone",
  schedule: "schedule",
} as const;

/**
 * @hime5 fu4-zizmor-documents.dependabot.access-by-name
 */
export const ACCESS = { allow: "allow", deny: "deny" } as const;

export const ALLOW_DENY = [ACCESS.allow, ACCESS.deny] as const;

export type AllowDeny = (typeof ALLOW_DENY)[number];

/** @hime5 fu4-zizmor-documents.dependabot.cooldown */
export interface Cooldown {
  readonly defaultDays: Option.Option<number>;
  readonly semverMajorDays: Option.Option<number>;
  readonly semverMinorDays: Option.Option<number>;
  readonly semverPatchDays: Option.Option<number>;
}

/** @hime5 fu4-zizmor-documents.dependabot.update-model */
export interface UpdateModel {
  readonly packageEcosystem: string;
  readonly insecureExternalCodeExecution: AllowDeny;
  readonly cooldown: Option.Option<Cooldown>;
  readonly multiEcosystemGroup: Option.Option<string>;
}

/** @hime5 fu4-zizmor-documents.dependabot.dependabot-model */
export interface DependabotModel {
  readonly updates: readonly UpdateModel[];
}
