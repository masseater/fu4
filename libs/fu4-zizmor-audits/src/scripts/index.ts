export { is, isNot, isOperand, next, reaches, reachesWithout, startsWith, take } from "./args.ts";
export type { Predicate, Taken } from "./args.ts";
export { environmentWrites } from "./environment-writes.ts";
export { matchingCommands, stepCommands } from "./script.ts";
export type { ScriptParser } from "./script.ts";
export { normalizeShell } from "./shell.ts";
