/** @hime5 fu4.test.skill-lint.expected-config */
export const EXPECTED_CONFIG = `import { defineConfig } from "@r_masseater/vpa";
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";

export default defineConfig({
  fu4: {
    extends: [
      recommended({
        actionlint: { "self-hosted-runner": { labels: ["gpu"] } },
        zizmor: { online: false },
      }),
    ],
    rules: { "zizmor/unpinned-uses": "off" },
    overrides: [
      {
        files: [".github/workflows/release.yml"],
        rules: { "practices/full-history-checkout": "off" },
      },
    ],
    ignores: [".github/workflows/vendored-*.yml"],
  },
  run: { tasks: { fu4: fu4().task } },
});
`;

/** @hime5 fu4.test.skill-lint.mistake-config */
export const MISTAKE_CONFIG = `import { defineConfig } from "@r_masseater/vpa";
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";

export default defineConfig({
  fu4: {
    extends: [
      recommended({
        actionlint: { "self-hosted-runner": { labels: ["gpu"] } },
        zizmor: { online: false },
      }),
    ],
    rules: { "unpinned-uses": "off" },
    overrides: [
      {
        files: [".github/workflows/release.yml"],
        rules: { "full-history-checkout": "off" },
      },
    ],
    ignores: [".github/workflows/vendored-*.yml"],
  },
  run: { tasks: { fu4: fu4().task } },
});
`;
