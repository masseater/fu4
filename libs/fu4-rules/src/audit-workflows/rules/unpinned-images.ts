import { Array as Arr, Option, pipe } from "effect";

import { dockerLocation } from "#/audit-workflows/action.ts";
import type { Audit, Drafts } from "#/audit-workflows/audit.ts";
import { literalItems } from "#/audit-workflows/common.ts";
import { at, confidence, finding, persona, severity, SEVERITY } from "#/audit-workflows/finding.ts";
import { annotated, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import type { MatrixView } from "#/audit-workflows/step.ts";
import { stepLocation, stepsOf } from "#/audit-workflows/workflow-steps.ts";
import { jobLocation, matrixOf } from "#/audit-workflows/workflow.ts";

import { candidatesOf } from "./unpinned-images-candidates.ts";
import type { ImageAt } from "./unpinned-images-candidates.ts";

/** @hime5 fu4-rules.unpinned-images.meta */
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

/** @hime5 fu4-rules.unpinned-images.audit */
export const unpinnedImages: Audit = {
  ...meta,
  dockerAction: (action) => {
    const { runs } = action.model;
    if (runs.type !== "docker" || runs.image.type !== "image") {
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
