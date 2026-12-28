import { addonTest, addonTasks } from "@r_masseater/msch/addon-tasks";
import { cargoInputs } from "@r_masseater/msch/cargo-inputs";
import { library } from "@r_masseater/msch/library";
import { Match } from "effect";
import { defineConfig } from "vite-plus";

/** @hime5 fu4.build.command */
const BUILD = Match.value(process.platform).pipe(
  Match.when("win32", () => "build-addon"),
  Match.orElse(() => "build-addon --crate native/blood/package.blood"),
);

/** @hime5 fu4.build.inputs */
const inputs = await cargoInputs({
  directory: import.meta.dirname,
  extras: ["native/blood/**", "workspace.blood"],
});

export default defineConfig({
  msch: { oracles: true },
  run: {
    tasks: {
      verify: { command: [], dependsOn: ["build"] },
      ...(await addonTasks({
        directory: import.meta.dirname,
        command: BUILD,
        crate: "fu4",
        release: true,
      })),
      native: {
        command: `${BUILD} --profile dev`,
        cache: { input: [...inputs], output: ["native/*.node"] },
      },
      "native:release": {
        command: `${BUILD} --profile release`,
        cache: { input: [...inputs], output: ["native/release/*.node"] },
      },
      test: { ...addonTest(), command: "blood test native/blood && vp test run" },
    },
  },
  pack: await library({ directory: import.meta.dirname }),
  test: {
    include: ["src/**/*.test.ts"],
    isolate: false,
    testTimeout: 600_000,
  },
});
