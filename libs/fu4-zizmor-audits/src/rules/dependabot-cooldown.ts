import { ECOSYSTEM } from "@r_masseater/fu4-zizmor-documents/dependabot";
import type { Cooldown, UpdateModel } from "@r_masseater/fu4-zizmor-documents/dependabot";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import {
  SEVERITY,
  addKeys,
  annotated,
  at,
  confidence,
  finding,
  fixedBy,
  primary,
  replaceValue,
  severity,
  withKeys,
} from "#/findings/index.ts";
import type { FindingDraft, SymbolicLocation } from "#/findings/index.ts";
import { updateLocation, updateLocationWithGrip, updatesOf } from "#/views/index.ts";
import type { UpdateView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.dependabot-cooldown-meta */
const meta = {
  ident: "dependabot-cooldown",
  desc: "insufficient cooldown in Dependabot updates",
} as const;

/** @hime5 fu4-zizmor-audits.rules.default-days */
const DEFAULT_DAYS = 3;

/** @hime5 fu4-zizmor-audits.rules.default-key */
const DEFAULT_KEY = "default-days";

/** @hime5 fu4-zizmor-audits.rules.semver-ecosystems */
const SEMVER_ECOSYSTEMS: ReadonlySet<string> = new Set([
  ECOSYSTEM.apm,
  ECOSYSTEM.bun,
  ECOSYSTEM.bundler,
  ECOSYSTEM.cargo,
  ECOSYSTEM.composer,
  ECOSYSTEM.conda,
  ECOSYSTEM.deno,
  ECOSYSTEM.dotnetSdk,
  ECOSYSTEM.elm,
  ECOSYSTEM.gomod,
  ECOSYSTEM.gradle,
  ECOSYSTEM.julia,
  ECOSYSTEM.maven,
  ECOSYSTEM.mix,
  ECOSYSTEM.npm,
  ECOSYSTEM.nuget,
  ECOSYSTEM.pip,
  ECOSYSTEM.pub,
  ECOSYSTEM.rustToolchain,
  ECOSYSTEM.sbt,
  ECOSYSTEM.swift,
  ECOSYSTEM.uv,
]);

/** @hime5 fu4-zizmor-audits.rules.semver-key */
type SemverKey = readonly [string, (cooldown: Cooldown) => Option.Option<number>];

/** @hime5 fu4-zizmor-audits.rules.semver-keys */
const SEMVER_KEYS: readonly SemverKey[] = [
  ["semver-major-days", ({ semverMajorDays }): Option.Option<number> => semverMajorDays],
  ["semver-minor-days", ({ semverMinorDays }): Option.Option<number> => semverMinorDays],
  ["semver-patch-days", ({ semverPatchDays }): Option.Option<number> => semverPatchDays],
];

/** @hime5 fu4-zizmor-audits.rules.configured */
interface Configured {
  readonly minimum: number;
  readonly update: UpdateView;
  readonly cooldown: Cooldown;
}

const implicit = (minimum: number): string =>
  `insufficient implicit default-days (less than ${String(minimum)})`;

const draftAt = (location: SymbolicLocation): FindingDraft =>
  pipe(finding(meta), at(location), confidence(SEVERITY.high), severity(SEVERITY.medium));

const raisedTo =
  (minimum: number): ((location: SymbolicLocation) => (draft: FindingDraft) => FindingDraft) =>
  (location) =>
    fixedBy(replaceValue(location.route, String(minimum)));

const semverDrafts = ({ minimum, update, cooldown }: Configured): readonly FindingDraft[] =>
  pipe(
    SEMVER_KEYS,
    Arr.filter(([, days]) => Option.exists(days(cooldown), (value) => value < minimum)),
    Arr.map(([key]) => {
      const location = pipe(updateLocation(update), withKeys("cooldown", key), primary);
      return raisedTo(minimum)(location)(draftAt(location));
    }),
  );

const allSemverSet = (cooldown: Cooldown): boolean =>
  pipe(
    SEMVER_KEYS,
    Arr.every(([, days]) => Option.isSome(days(cooldown))),
  );

const defaultLocation = ({ minimum, update, cooldown }: Configured): SymbolicLocation => {
  const base = updateLocation(update);
  return Option.match(cooldown.defaultDays, {
    onNone: () => pipe(base, withKeys("cooldown"), primary, annotated(implicit(minimum))),
    onSome: () =>
      pipe(
        base,
        withKeys("cooldown", DEFAULT_KEY),
        primary,
        annotated(`insufficient default-days configured (less than ${String(minimum)})`),
      ),
  });
};

const defaultDraft = (configured: Configured): readonly FindingDraft[] => {
  if (Option.getOrElse(configured.cooldown.defaultDays, () => DEFAULT_DAYS) >= configured.minimum) {
    return [];
  }
  const { minimum, cooldown } = configured;
  const location = defaultLocation(configured);
  const fix = Option.match(cooldown.defaultDays, {
    onNone: () => fixedBy(addKeys(location.route, [DEFAULT_KEY], String(minimum))),
    onSome: () => raisedTo(minimum)(location),
  });
  return [fix(draftAt(location))];
};

const cooldownDrafts = (model: UpdateModel, configured: Configured): readonly FindingDraft[] => {
  if (!SEMVER_ECOSYSTEMS.has(model.packageEcosystem)) {
    return defaultDraft(configured);
  }
  const semver = semverDrafts(configured);
  if (allSemverSet(configured.cooldown)) {
    return semver;
  }
  return [...semver, ...defaultDraft(configured)];
};

const missingDrafts = (minimum: number, update: UpdateView): readonly FindingDraft[] => {
  if (minimum <= DEFAULT_DAYS) {
    return [];
  }
  const { route } = updateLocation(update);
  const days = String(minimum);
  return [
    pipe(
      updateLocationWithGrip(update),
      primary,
      annotated(implicit(minimum)),
      draftAt,
      fixedBy(addKeys(route, ["cooldown", DEFAULT_KEY], days)),
    ),
  ];
};

const draftsOf =
  (minimum: number) =>
  (update: UpdateView): readonly FindingDraft[] =>
    pipe(
      Option.toArray(Arr.get(update.input.model.updates, update.index)),
      Arr.flatMap((model) =>
        Option.match(model.cooldown, {
          onNone: () => missingDrafts(minimum, update),
          onSome: (cooldown) => cooldownDrafts(model, { minimum, update, cooldown }),
        }),
      ),
    );

/** @hime5 fu4-zizmor-audits.rules.dependabot-cooldown-audit */
export const dependabotCooldown: Audit = {
  ...meta,
  dependabot: (dependabot, context) =>
    pipe(updatesOf(dependabot), Arr.flatMap(draftsOf(context.config.cooldownDays))),
};
