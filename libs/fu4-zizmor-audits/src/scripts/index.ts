export { is, isNot, isOperand, next, reaches, reachesWithout, startsWith, take } from "./args.ts";
export type { Predicate, Taken } from "./args.ts";
export {
  dialectOf,
  maskedTreeOf,
  matchingCommands,
  originalOf,
  scriptDialectOf,
  stepCommands,
  treeOf,
  PWSH_NODE,
} from "./script.ts";
export type { Dialect, ScriptParser } from "./script.ts";
export { normalizeShell } from "./shell.ts";
