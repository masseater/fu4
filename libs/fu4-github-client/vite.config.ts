import { defineConfig } from "vite-plus";

export default defineConfig({
  presets: { oracles: true },
  test: {
    testTimeout: 600_000,
  },
});
