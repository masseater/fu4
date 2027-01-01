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
  firstNamed,
  flagsOf,
  hasError,
  isArithmeticCommand,
  isAssignmentOnly,
  isBroken,
  keywordOf,
  sameNode,
} from "./node.ts";
export { hasAllexport } from "./options.ts";
export { splitAtThen, statementsOf } from "./statements.ts";
export { commandWrites, descriptorOf } from "./writes.ts";
