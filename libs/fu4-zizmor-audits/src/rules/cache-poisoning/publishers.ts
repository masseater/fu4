import { Array as Arr, pipe } from "effect";

import { TOGGLE, BOOLEAN, configurable, field, fixed } from "#/rules/coordinates/index.ts";
import type { Coordinate } from "#/rules/coordinates/index.ts";

/** @hime5 fu4-zizmor-audits.cache-poisoning.push-input */
const PUSH_INPUT = "push" as const;

/** @hime5 fu4-zizmor-audits.cache-poisoning.releasers */
const RELEASERS = [
  "pypa/gh-action-pypi-publish",
  "rubygems/release-gem",
  "jreleaser/release-action",
  "goreleaser/goreleaser-action",
  "softprops/action-gh-release",
  "release-drafter/release-drafter",
  "googleapis/release-please-action",
];

/** @hime5 fu4-zizmor-audits.cache-poisoning.deployers */
const DEPLOYERS = [
  "redhat-actions/push-to-registry",
  "aws-actions/amazon-ecs-deploy-task-definition",
  "aws-actions/aws-cloudformation-github-deploy",
  "Azure/aci-deploy",
  "Azure/container-apps-deploy-action",
  "Azure/functions-action",
  "Azure/sql-action",
  "cloudflare/wrangler-action",
  "google-github-actions/deploy-appengine",
  "google-github-actions/deploy-cloudrun",
  "google-github-actions/deploy-cloud-functions",
];

const fixedAll = (uses: readonly string[]): readonly Coordinate[] => pipe(uses, Arr.map(fixed));

/** @hime5 fu4-zizmor-audits.cache-poisoning.publishers */
export const PUBLISHERS: readonly Coordinate[] = [
  ...fixedAll(RELEASERS),
  configurable("docker/build-push-action")(field(TOGGLE.optIn)(PUSH_INPUT)(BOOLEAN)(true)),
  ...fixedAll(DEPLOYERS),
];
