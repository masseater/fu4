import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
  },
  run: {
    tasks: {
      test: {
        command: "vp test run",
        cache: lockedCache(),
      },
    },
  },
});
