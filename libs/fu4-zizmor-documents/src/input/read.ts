import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { InputKind, Source, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { EMPTY_FILE, documentOf } from "@r_masseater/fu4-rule-kit/yamlpath";
import type { Document, Fault } from "@r_masseater/fu4-rule-kit/yamlpath";
import { baseName } from "@r_masseater/quinvaro";
import { Option, Result, pipe } from "effect";

import { decodeAction } from "#/action/index.ts";
import { decodeDependabot } from "#/dependabot/index.ts";
import { decodePreCommitConfig, decodePreCommitHooks } from "#/pre-commit/index.ts";
import { decodeWorkflow } from "#/workflow/index.ts";

import type { AuditInput } from "./model.ts";

/** @hime5 fu4-zizmor-documents.input.pre-commit-hooks-file */
const HOOKS = ".pre-commit-hooks.yaml";

/** @hime5 fu4-zizmor-documents.input.decoded-cache */
const cache = new WeakMap<Source, Result.Result<AuditInput, Fault>>();

/** @hime5 fu4-zizmor-documents.input.base */
interface Base {
  readonly filename: string;
  readonly path: string;
  readonly source: Source;
  readonly document: Document;
}

/** @hime5 fu4-zizmor-documents.input.build */
type Build = (base: Base) => (node: YamlNode) => Result.Result<AuditInput, Fault>;

const preCommit: Build = (base) => (node) => {
  if (base.filename === HOOKS) {
    return Result.map(decodePreCommitHooks(node), (model): AuditInput => ({
      ...base,
      kind: "pre-commit-hooks",
      model,
    }));
  }
  return Result.map(decodePreCommitConfig(node), (model): AuditInput => ({
    ...base,
    kind: "pre-commit-config",
    model,
  }));
};

/** @hime5 fu4-zizmor-documents.input.builders */
const BUILDERS: Readonly<Record<InputKind, Build>> = {
  [INPUT_KIND.workflow]: (base) => (node) =>
    Result.map(decodeWorkflow(node), (model): AuditInput => ({ ...base, kind: "workflow", model })),
  [INPUT_KIND.action]: (base) => (node) =>
    Result.map(decodeAction(node), (model): AuditInput => ({ ...base, kind: "action", model })),
  [INPUT_KIND.dependabot]: (base) => (node) =>
    Result.map(decodeDependabot(node), (model): AuditInput => ({
      ...base,
      kind: "dependabot",
      model,
    })),
  [INPUT_KIND["pre-commit"]]: preCommit,
};

const decoded = (kind: InputKind, path: string, source: Source): Result.Result<AuditInput, Fault> =>
  Result.flatMap(documentOf(source), (document) => {
    const build = BUILDERS[kind]({ filename: baseName(path), path, source, document });
    return pipe(
      Option.fromNullishOr(source.yaml),
      Result.fromOption(() => EMPTY_FILE),
      Result.flatMap(build),
    );
  });

export const inputOf =
  (kind: InputKind) =>
  (path: string) =>
  (source: Source): Result.Result<AuditInput, Fault> =>
    cache.getOrInsertComputed(source, () => decoded(kind, path, source));
