import { Option, String as Str, pipe } from "effect";

/** @hime5 fu4-github-data.generate-data.node-prefix */
const NODE = "node";

/** @hime5 fu4-github-data.generate-data.minimum-node */
const MINIMUM_NODE = 20;

export const isRetiredRuntime = (using: string): boolean =>
  pipe(
    Option.some(using),
    Option.filter(Str.startsWith(NODE)),
    Option.map((runtime) => Number(Str.slice(NODE.length)(runtime))),
    Option.exists((version) => Number.isInteger(version) && version < MINIMUM_NODE),
  );
