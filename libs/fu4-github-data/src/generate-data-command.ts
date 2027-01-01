import { Command } from "effect/cli";

import { generateData } from "#/generate-data/index.ts";

/** @hime5 fu4-github-data.generate-data-command.output */
const OUTPUT = new URL(".", import.meta.url).pathname;

/**
 * @hime5 fu4-github-data.generate-data-command.command
 * @internal
 */
export const command = Command.make("generate-data", {}, () => generateData(OUTPUT)).pipe(
  Command.withDescription("Downloads the data that the rules read from its upstreams"),
);
