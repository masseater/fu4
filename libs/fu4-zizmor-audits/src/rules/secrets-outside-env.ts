import { childOf, contexts, singleTail } from "@r_masseater/fu4-expression-tree/contexts";
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { asBare, fencedInRoute, parseBare } from "#/expressions/index.ts";
import {
  annotated,
  at,
  atRaw,
  finding,
  hidden,
  primary,
  subfeatureLocation,
} from "#/findings/index.ts";
import { subfeatureOf } from "#/subfeature/index.ts";
import { hasEvent, jobLocation, jobLocationWithGrip } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.secrets-outside-env-meta */
const meta = {
  ident: "secrets-outside-env",
  desc: "secrets referenced without a dedicated environment",
} as const;

/** @hime5 fu4-zizmor-audits.rules.outside */
const OUTSIDE = "secret is accessed outside of a dedicated environment";

/** @hime5 fu4-zizmor-audits.rules.always-given */
const ALWAYS_GIVEN = "github_token";

const isSecret = childOf("secrets");

/** @hime5 fu4-zizmor-audits.rules.secrets-outside-env-audit */
export const secretsOutsideEnv: Audit = {
  ...meta,
  normalJob: (job) => {
    if (hasEvent(job.workflow)(EVENT.workflow_call) || Option.isSome(job.model.environment)) {
      return [];
    }
    const { document } = job.workflow;
    const location = jobLocation(job);
    return pipe(
      fencedInRoute(document)(location.route),
      Arr.flatMap((fenced) =>
        pipe(
          parseBare(asBare(fenced.expr)),
          Option.toArray,
          Arr.flatMap(contexts),
          Arr.filter(({ context: each }) => isSecret(each)),
          Arr.filter(
            ({ context: each }) =>
              !Option.exists(singleTail(each), (name) => Str.toLowerCase(name) === ALWAYS_GIVEN),
          ),
          Arr.map(({ spanned }) => {
            const symbolic = pipe(location, primary, annotated(OUTSIDE));
            const within = subfeatureOf(fenced.start + spanned.origin.start)(spanned.origin.raw);
            return pipe(
              finding(meta),
              at(hidden(location)),
              at(jobLocationWithGrip(job)),
              atRaw(subfeatureLocation(document)(symbolic, within)),
            );
          }),
        ),
      ),
    );
  },
};
