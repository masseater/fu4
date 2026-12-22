import { Command } from "effect/cli";

import { generateData } from "./generate-data/index.ts";

/** @hime5 fu4-rules.generate-data-command.output */
const OUTPUT = new URL("./upstream", import.meta.url).pathname;

/**
 * @hime5 fu4-rules.generate-data-command.command
 * @internal
 */
export const command = Command.make("generate-data", {}, () => generateData(OUTPUT)).pipe(
  Command.withDescription("Downloads the data that the rules read from its upstreams"),
);
