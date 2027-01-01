import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { definePlugin, fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import type { Audit } from "#/auditing/index.ts";
import { settingsOf } from "#/config/index.ts";
import {
  at,
  atPath,
  primary,
  rootLocation,
  singleDraft,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

import { auditRule } from "./rule.ts";

/** @hime5 fu4-zizmor-audits.test.unlocated-findings.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-zizmor-audits.test.unlocated-findings.meta */
const meta = { ident: "probe", desc: "probe" } as const;

/** @hime5 fu4-zizmor-audits.test.unlocated-findings.stopped */
const STOPPED = "the rule stopped with an error and did not check the whole file: Error: ";

const probePlugin = (workflow: NonNullable<Audit["workflow"]>): ReturnType<typeof definePlugin> =>
  definePlugin({
    rules: { probe: auditRule(settingsOf([meta.ident]))({ ...meta, workflow }) },
  });

const messagesOf = (workflow: NonNullable<Audit["workflow"]>): Promise<readonly string[]> =>
  lintFiles(fu4(), {
    files: { ".github/workflows/ci.yml": "name: ci\non: push\njobs: {}\n" },
    settings: {
      plugins: { probe: probePlugin(workflow) },
      rules: { "probe/probe": "error" },
    },
  }).pipe(Effect.map(Arr.map(({ message }) => message)), services.runPromise);

const nameWith = (text: string): SymbolicLocation =>
  pipe(rootLocation("the name"), withKeys("name"), withinText(text));

test("an audit whose finding has no place in the file stops with the reason", () =>
  expect(
    messagesOf(() => [
      ...singleDraft(meta, atPath(nameWith("ci"), primary)),
      ...singleDraft(meta, atPath(nameWith("absent"), primary)),
    ]),
  ).resolves.toStrictEqual([`${STOPPED}failed to locate subfeature`]));

test("an audit whose finding marks no primary place stops with the reason", () =>
  expect(
    messagesOf(() => singleDraft(meta, at(nameWith("ci"), nameWith("c")))),
  ).resolves.toStrictEqual([
    `${STOPPED}API misuse: at least one location must be marked with primary()`,
  ]));
