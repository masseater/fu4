import { library } from "@r_masseater/msch/library";
import { LOCKED } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: await library({ directory: import.meta.dirname }),
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
    testTimeout: 600_000,
  },
  run: {
    tasks: {
      "generate-data": { command: "node bin/generate-data.ts", cache: false },
      build: { command: "vp pack", cache: LOCKED },
      test: {
        command: "vp test run",
        dependsOn: [{ task: "native", from: ["devDependencies"] }],
        cache: LOCKED,
      },
    },
  },
});
