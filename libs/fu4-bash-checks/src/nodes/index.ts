export { arithmeticWrites, isOnlyWritten } from "./arithmetic.ts";
export { isAppending, targetOf } from "./assignment.ts";
export type { Target } from "./assignment.ts";
export { BASH_NODE, COMPOUND_WORDS } from "./bash-node.ts";
export {
  argumentsOf,
  commandNameOf,
  effectiveWordOf,
  literalOf,
  wordNodesOf,
} from "./command-name.ts";
export {
  SCOPED_BUILTINS,
  ancestors,
  assignmentNameOf,
  contains,
  flagsOf,
  hasError,
  isArithmeticCommand,
  isAssignmentOnly,
  isBroken,
  keywordOf,
  sameNode,
} from "./node.ts";
export { firstNamed } from "./first-named.ts";
export { letReads } from "./let.ts";
export { hasAllexport } from "./options.ts";
export { splitAtThen, statementsOf } from "./statements.ts";
export type { Write } from "./write.ts";
export { commandWrites } from "./writes.ts";
