import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: { oracles: true },
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
    testTimeout: 600_000,
  },
});
