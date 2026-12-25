import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: { oracles: true, fallow: { dynamicallyLoaded: ["src/generate-data-command.ts"] } },
  pack: await library({ directory: import.meta.dirname }),
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
    testTimeout: 600_000,
  },
  run: {
    tasks: {
      "generate-data": { command: "node bin/generate-data.ts", cache: false },
      build: { command: "vp pack", cache: lockedCache() },
      test: {
        command: "vp test run",
        dependsOn: [{ task: "native", from: ["devDependencies"] }],
        cache: lockedCache(),
      },
    },
  },
});
