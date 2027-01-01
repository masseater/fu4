import { dataflowContexts } from "@r_masseater/fu4-expression-tree/contexts";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { extractAllFenced, parseBare } from "#/expressions/index.ts";
import {
  annotated,
  at,
  atPath,
  finding,
  hidden,
  primary,
  withSubfeature,
} from "#/findings/index.ts";
import { subfeatureOf } from "#/subfeature/index.ts";
import type { Subfeature } from "#/subfeature/index.ts";
import type { StepView } from "#/views/index.ts";

import { isInjectable } from "./injectable.ts";
import { scriptsOf } from "./sinks.ts";

/** @hime5 fu4-zizmor-audits.template-injection.meta */
const meta = {
  ident: "template-injection",
  desc: "code injection via template expansion",
} as const;

const injectable = (text: string, view: StepView): readonly Subfeature[] =>
  Arr.flatMap(extractAllFenced(text), ({ expr, start }) =>
    parseBare(expr.raw).pipe(
      Option.toArray,
      Arr.flatMap((parsed) => {
        const bad = pipe(
          dataflowContexts(parsed),
          Arr.filter(({ context }) => isInjectable(view)(context)),
          Arr.map(({ spanned }) => spanned.origin),
        );
        return pipe(
          Arr.match(bad, { onEmpty: () => [parsed.origin], onNonEmpty: (origins) => origins }),
          Arr.map((origin) => subfeatureOf(start + origin.start)(origin.raw)),
        );
      }),
    ),
  );

const step = (view: StepView): Drafts =>
  Arr.flatMap(scriptsOf(view), (script) =>
    Arr.map(injectable(script.text, view), (subfeature) =>
      pipe(
        finding(meta),
        at(hidden(view.location)),
        atPath(
          script.location,
          primary,
          withSubfeature(subfeature),
          annotated("may expand into attacker-controllable code"),
        ),
        at(...script.related),
      ),
    ),
  );

/** @hime5 fu4-zizmor-audits.template-injection.audit */
export const templateInjection: Audit = { ...meta, step, compositeStep: step };
