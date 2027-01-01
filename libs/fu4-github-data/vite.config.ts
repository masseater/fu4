import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    testTimeout: 600_000,
  },
  run: {
    tasks: {
      "generate-data": { command: "node bin/generate-data.ts", cache: false },
    },
  },
});
