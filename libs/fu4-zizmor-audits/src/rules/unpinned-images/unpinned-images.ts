import { RUNS_KIND } from "@r_masseater/fu4-workflow-model/action";
import { literalItems } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  confidence,
  finding,
  persona,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import { dockerLocation, jobLocation, matrixOf, stepLocation, stepsOf } from "#/views/index.ts";
import type { MatrixView } from "#/views/index.ts";

import { candidatesOf } from "./candidates.ts";
import type { ImageAt } from "./candidates.ts";

/** @hime5 fu4-zizmor-audits.unpinned-images.meta */
const meta = { ident: "unpinned-images", desc: "unpinned image references" } as const;

const classify = (images: readonly ImageAt[], matrix: Option.Option<MatrixView>): Drafts =>
  pipe(
    images,
    Arr.flatMap((entry) =>
      Arr.map(candidatesOf(matrix)(entry), (candidate) =>
        pipe(
          finding(meta),
          severity(SEVERITY.high),
          confidence(candidate.confidence),
          persona(candidate.persona),
          at(annotated(candidate.annotation)(candidate.location)),
          at(...candidate.related),
        ),
      ),
    ),
  );

/** @hime5 fu4-zizmor-audits.unpinned-images.audit */
export const unpinnedImages: Audit = {
  ...meta,
  dockerAction: (action) => {
    const { runs } = action.model;
    if (runs.type !== RUNS_KIND.docker || runs.image.type !== "image") {
      return [];
    }
    return classify([[runs.image.image, withKeys("image")(dockerLocation(action))]], Option.none());
  },
  normalJob: (job) => {
    const base = primary(jobLocation(job));
    const container = job.model.container.pipe(
      Option.toArray,
      Arr.map((each) => {
        if (each.type === "name") {
          return [each.image, withKeys("container")(base)] as const;
        }
        return [each.image, withKeys("container", "image")(base)] as const;
      }),
    );
    const services = pipe(
      literalItems(job.model.services),
      Arr.flatMap(([service, each]) => {
        if (each.type === "container") {
          return [[each.image, withKeys("services", service, "image")(base)] as const];
        }
        return [];
      }),
    );
    const steps = Arr.flatMap(stepsOf(job), (step) => {
      const { body } = step.model;
      if (body.type !== "uses" || body.uses.type !== "docker") {
        return [];
      }
      const { uses } = body;
      return [
        [
          { type: "literal", value: uses } as const,
          pipe(stepLocation(step), primary, withKeys("uses"), withinText(uses.raw)),
        ] as const,
      ];
    });
    return classify([...container, ...services, ...steps], matrixOf(job));
  },
};
