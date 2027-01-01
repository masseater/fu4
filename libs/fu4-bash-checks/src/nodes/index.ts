export { isAppending, targetOf } from "./assignment.ts";
export type { Target } from "./assignment.ts";
export { BASH_NODE } from "./bash-node.ts";
export { argumentsOf, commandNameOf, effectiveWordOf, literalOf } from "./command-name.ts";
export {
  ancestors,
  assignmentNameOf,
  contains,
  firstNamed,
  hasError,
  isArithmeticCommand,
  isBroken,
  keywordOf,
  sameNode,
} from "./node.ts";
export { hasAllexport } from "./options.ts";
export { commandWrites, descriptorOf } from "./writes.ts";
