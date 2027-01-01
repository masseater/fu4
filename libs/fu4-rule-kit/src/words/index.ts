import { SCRIPT_LANGUAGE } from "#/engine/index.ts";

/** @hime5 fu4-rule-kit.words.shell-by-name */
export const SHELL = {
  bash: SCRIPT_LANGUAGE.bash,
  sh: "sh",
  zsh: "zsh",
  pwsh: "pwsh",
  cmd: "cmd",
  python: "python",
} as const;

/** @hime5 fu4-rule-kit.words.command-word-by-name */
export const COMMAND_WORD = {
  alias: "alias",
  docker: "docker",
  npm: "npm",
  nuget: "nuget",
  push: "push",
  read: "read",
} as const;
