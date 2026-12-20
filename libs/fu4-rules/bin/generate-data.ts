import { enableCompileCache } from "node:module";

enableCompileCache();

const { runMain } = await import("@r_masseater/node-repo/node-main");
const { generateData } = await import("#/generate-data/index.ts");

/** @hime5 fu4-rules.generate-data.output */
const output = new URL("../src/upstream", import.meta.url).pathname;
runMain("generate-data")(generateData(output));
