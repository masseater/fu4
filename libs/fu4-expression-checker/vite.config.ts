import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: { oracles: true },
  test: {
    testTimeout: 600_000,
  },
});
