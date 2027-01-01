import runners from "@r_masseater/fu4-github-data/github/runners.json" with { type: "json" };
import { quote, quotes } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Record as Rec, String as Str } from "effect";

type Hosted = (typeof runners.hosted)[number];

/** @hime5 fu4-actionlint-rules.job-rules.compat */
export type Compat = readonly string[];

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

export const compatOf = (label: string): Option.Option<Compat> =>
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

const isOther = (label: string): boolean =>
  pipe(
    SELF_OTHER,
    Arr.some((other) => Str.toLowerCase(other) === Str.toLowerCase(label)),
  );

export const checkKnown = (label: Text): readonly Finding[] =>
  when(Option.isNone(compatOf(label.value)) && !isOther(label.value), () => ({
    at: label,
    message: `label ${quote(label.value)} is unknown. available labels are ${quotes(KNOWN_LABELS)}`,
  }));
