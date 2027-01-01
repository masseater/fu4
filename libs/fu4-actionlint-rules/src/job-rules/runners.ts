import runners from "@r_masseater/fu4-github-data/github/runners.json" with { type: "json" };
import { quote, quotes } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-rule-kit/yaml";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { pathMatch } from "#/glob/index.ts";

/** @hime5 fu4-actionlint-rules.job-rules.config-name */
const CONFIG_NAME = "the fu4 section of vite.config.ts";

/** @hime5 fu4-actionlint-rules.job-rules.hosted-type */
interface Hosted {
  readonly label: string;
  readonly os: string;
  readonly image: string;
}

/** @hime5 fu4-actionlint-rules.job-rules.compat */
export type Compat = readonly string[];

/** @hime5 fu4-actionlint-rules.job-rules.invalid */
export const INVALID: Compat = [];

/** @hime5 fu4-actionlint-rules.job-rules.hosted */
const HOSTED: readonly Hosted[] = runners.hosted;

/** @hime5 fu4-actionlint-rules.job-rules.self-os */
const SELF_OS: readonly string[] = runners.selfHosted.os;

/** @hime5 fu4-actionlint-rules.job-rules.self-other */
const SELF_OTHER: readonly string[] = runners.selfHosted.other;

/** @hime5 fu4-actionlint-rules.job-rules.known-labels */
const KNOWN_LABELS: readonly string[] = [
  ...pipe(
    HOSTED,
    Arr.map((hosted) => hosted.label),
  ),
  ...SELF_OTHER,
  ...SELF_OS,
];

/** @hime5 fu4-actionlint-rules.job-rules.hosted-compats */
const hostedCompats: Readonly<Record<string, Compat>> = Rec.fromEntries(
  pipe(
    HOSTED,
    Arr.map((hosted) => [Str.toLowerCase(hosted.label), [hosted.image]] as const),
  ),
);

/** @hime5 fu4-actionlint-rules.job-rules.os-compats */
const osCompats: Readonly<Record<string, Compat>> = Rec.fromEntries(
  pipe(
    SELF_OS,
    Arr.map(
      (os) =>
        [
          os,
          pipe(
            HOSTED,
            Arr.filter((hosted) => hosted.os === os),
            Arr.map((hosted) => hosted.image),
            Arr.dedupe,
          ),
        ] as const,
    ),
  ),
);

const compatOf = (label: string): Option.Option<Compat> =>
  Option.orElse(Rec.get(hostedCompats, Str.toLowerCase(label)), () =>
    Rec.get(osCompats, Str.toLowerCase(label)),
  );

export const overlaps =
  (left: Compat) =>
  (right: Compat): boolean =>
    pipe(
      left,
      Arr.some((image) => Arr.contains(right, image)),
    );

export const labelVerifier =
  (fail: Fail, known: readonly string[]) =>
  (label: Text): Compat => {
    const found = compatOf(label.value);
    if (Option.isSome(found)) {
      return found.value;
    }
    const lower = Str.toLowerCase(label.value);
    const isOther = pipe(
      SELF_OTHER,
      Arr.some((other) => Str.toLowerCase(other) === lower),
    );
    const isKnown = pipe(
      known,
      Arr.some((pattern) => pathMatch(pattern)(label.value)),
    );
    if (isOther || isKnown) {
      return INVALID;
    }
    fail(
      label,
      `label ${quote(label.value)} is unknown. available labels are ${quotes([...KNOWN_LABELS, ...known])}. if it is a custom label for self-hosted runner, set list of labels in ${CONFIG_NAME}`,
    );
    return INVALID;
  };
