/** @hime5 fu4-rules.test.skill-official.expected-config */
export const EXPECTED_CONFIG = `import { defineConfig } from "@r_masseater/vpa";
import { fu4 } from "@r_masseater/fu4";
import { recommended } from "@r_masseater/fu4-rules";

export default defineConfig({
  fu4: {
    extends: [
      recommended({
        actionlint: { "self-hosted-runner": { labels: ["gpu"] } },
        zizmor: {
          rules: {
            "unpinned-uses": { config: { policies: { "actions/*": "ref-pin", "*": "hash-pin" } } },
          },
        },
      }),
    ],
  },
  run: { tasks: { fu4: fu4().task } },
});
`;

/** @hime5 fu4-rules.test.skill-official.separate-config */
export const SEPARATE_CONFIG = `import { defineConfig } from "@r_masseater/vpa";
import { fu4 } from "@r_masseater/fu4";
import { actionlint, zizmor } from "@r_masseater/fu4-rules";

export default defineConfig({
  fu4: {
    extends: [
      actionlint({ "self-hosted-runner": { labels: ["gpu"] } }),
      zizmor({
        rules: {
          "unpinned-uses": { config: { policies: { "actions/*": "ref-pin", "*": "hash-pin" } } },
        },
      }),
    ],
  },
  run: { tasks: { fu4: fu4().task } },
});
`;

/** @hime5 fu4-rules.test.skill-official.mistake-config */
export const MISTAKE_CONFIG = `import { defineConfig } from "@r_masseater/vpa";
import { fu4 } from "@r_masseater/fu4";
import { actionlint, recommended } from "@r_masseater/fu4-rules";

export default defineConfig({
  fu4: {
    extends: [
      recommended({
        actionlint: { "self-hosted-runner": { labels: ["gpu"] } },
        zizmor: {
          rules: {
            "unpinned-uses": { config: { policies: { "actions/*": "ref-pin", "*": "hash-pin" } } },
          },
        },
      }),
      actionlint({ "self-hosted-runner": { labels: ["linux-arm"] } }),
    ],
  },
  run: { tasks: { fu4: fu4().task } },
});
`;
