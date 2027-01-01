import { SCRIPT_LANGUAGE } from "#/engine/index.ts";

/** @hime5 fu4-rule-kit.commands.shell-by-name */
export const SHELL = {
  bash: SCRIPT_LANGUAGE.bash,
  sh: "sh",
  zsh: "zsh",
  pwsh: "pwsh",
  cmd: "cmd",
  python: "python",
} as const;
