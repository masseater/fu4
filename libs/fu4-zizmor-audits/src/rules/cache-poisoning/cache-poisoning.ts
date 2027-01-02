import { CACHE_MODE } from "@r_masseater/fu4-workflow-model/workflow-tree";
import type { NormalJob, ReusableJob } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { annotated, finding, fixedBy, replaceValue } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import {
  DANGEROUS_TRIGGERS,
  effectiveCacheMode,
  hasEvent,
  stepView,
  stepsOf,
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
  const cache = writesCache(job);
  if (!pipe(DANGEROUS_TRIGGERS, Arr.some(hasEvent(job.workflow))) || Option.isNone(cache)) {
    return [];
  }
  return [
    pipe(
      finding(meta)(annotated("cache writes enabled here")(cache.value)),
      fixedBy(replaceValue(cache.value.route, CACHE_MODE.none)),
    ),
  ];
};

const scenarioFindings = (job: NormalJob): Drafts => {
  const steps = pipe(stepsOf(job), Arr.map(stepView));
  return Option.match(scenarioOf(job)(steps), {
    onNone: () => [],
    onSome: (scenario) => pipe(steps, Arr.flatMap(cacheAware(scenario))),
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
