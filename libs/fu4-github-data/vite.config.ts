import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
    testTimeout: 600_000,
  },
  run: {
    tasks: {
      "generate-data": { command: "node bin/generate-data.ts", cache: false },
      test: {
        command: "vp test run",
        cache: lockedCache(),
      },
    },
  },
});
