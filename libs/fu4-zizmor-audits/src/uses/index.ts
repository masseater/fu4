export {
  commitRef,
  displayPattern,
  isUnhashed,
  isUnpinned,
  parsePattern,
  patternKey,
  patternMatches,
  refSlug,
  symbolicRef,
  targetRef,
  targetText,
  usesMatches,
  usesRef,
} from "./reference.ts";
export type { RepoRef, UsesPattern } from "./reference.ts";
export { isAtLeast, isBefore, parseVersion, rawVersionOf, versionOfComment } from "./version.ts";
export type { Version } from "./version.ts";
