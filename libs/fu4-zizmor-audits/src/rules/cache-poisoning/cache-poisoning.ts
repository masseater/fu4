import { CACHE_MODE } from "@r_masseater/fu4-workflow-model/model";
import type { NormalJob, ReusableJob } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  fixedBy,
  persona,
  primary,
  replaceValue,
  severity,
} from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import {
  DANGEROUS_TRIGGERS,
  effectiveCacheMode,
  jobLocationWithGrip,
  stepView,
  stepsOf,
  triggerAt,
} from "#/views/index.ts";

import { cacheAware, meta } from "./locations.ts";
import { scenarioOf } from "./scenario.ts";

const writesCache = (job: NormalJob | ReusableJob): Option.Option<SymbolicLocation> => {
  const cache = effectiveCacheMode(job);
  if (cache.mode !== CACHE_MODE.write && cache.mode !== CACHE_MODE.writeOnly) {
    return Option.none();
  }
  return cache.location;
};

const dangerousWrite = (job: NormalJob | ReusableJob): Drafts => {
  const trigger = pipe(
    DANGEROUS_TRIGGERS,
    Arr.findFirst((event) => triggerAt(event)(job.workflow)),
  );
  const cache = writesCache(job);
  if (Option.isNone(trigger) || Option.isNone(cache)) {
    return [];
  }
  const jobAt = annotated("this job can write to the cache")(jobLocationWithGrip(job));
  return [
    pipe(
      finding(meta),
      confidence(SEVERITY.high),
      severity(SEVERITY.high),
      persona(PERSONA.regular),
      at(jobAt),
      at(annotated("trigger provides elevated access to external actors")(trigger.value)),
      atPath(cache.value, primary, annotated("cache writes enabled here")),
      fixedBy(replaceValue(cache.value.route, CACHE_MODE.none)),
    ),
  ];
};

const scenarioFindings = (job: NormalJob): Drafts => {
  const steps = pipe(stepsOf(job), Arr.map(stepView));
  return Option.match(scenarioOf(job)(steps), {
    onNone: () => [],
    onSome: (scenario) =>
      pipe(
        steps,
        Arr.flatMap((step) => cacheAware(job.workflow)(scenario)(step)),
      ),
  });
};

/** @hime5 fu4-zizmor-audits.cache-poisoning.audit */
export const cachePoisoning: Audit = {
  ...meta,
  normalJob: (job) => {
    const dangerous = dangerousWrite(job);
    if (effectiveCacheMode(job).mode === CACHE_MODE.none) {
      return dangerous;
    }
    return [...dangerous, ...scenarioFindings(job)];
  },
  reusableJob: dangerousWrite,
};
