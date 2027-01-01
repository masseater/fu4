export { EMPTY_FILE, documentOf, nodesAt, offsetInsideComment, pointOf } from "./document.ts";
export type { Document, Fault, Point } from "./document.ts";
export { featureComments, withLeadingWhitespace } from "./feature.ts";
export { queryExact, queryKeyOnly, queryPretty } from "./modes.ts";
export {
  contentOf,
  endOf,
  isContainer,
  isMapping,
  isQuoted,
  isSequence,
  namedWhere,
} from "./nodes.ts";
export type { Component, Route } from "./query.ts";
