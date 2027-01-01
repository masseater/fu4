import data from "@r_masseater/fu4-github-data/github/action.json" with { type: "json" };
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, pipe, Record as Rec, String as Str } from "effect";

import { checkRuns, DOCS } from "./action-runs.ts";
import type { Local } from "./action-runs.ts";

/** @hime5 fu4-actionlint-rules.action-uses.branding-icons */
const ICONS: readonly string[] = data.icons;

/** @hime5 fu4-actionlint-rules.action-uses.branding-colors */
const COLORS: readonly string[] = data.colors;

const isUnknown = (value: string, known: readonly string[]): boolean =>
  Str.isNonEmpty(value) && !Arr.contains(known, Str.toLowerCase(value));

const checkBranding = (local: Local, name: string, path: string): readonly Finding[] => {
  const { icon, color } = local.action.metadata.branding;
  return [
    ...when(isUnknown(icon, ICONS), () => ({
      at: local.uses,
      message: `incorrect icon name ${quote(icon)} at branding.icon in metadata of ${name} action at ${path}. see the official document to know the exhaustive list of supported icons: ${DOCS}#brandingicon`,
    })),
    ...when(isUnknown(color, COLORS), () => ({
      at: local.uses,
      message: `incorrect color ${quote(color)} at branding.icon in metadata of ${name} action at ${path}. see the official document to know the exhaustive list of supported colors: ${DOCS}#brandingcolor`,
    })),
  ];
};

const checkDeprecations = (local: Local, name: string, path: string): readonly Finding[] =>
  pipe(
    Rec.values(local.action.metadata.inputs),
    Arr.filter((input) => input.deprecated && Str.isEmpty(input.deprecationMessage)),
    Arr.map((input) => ({
      at: local.uses,
      message: `input ${quote(input.name)} is deprecated but "deprecationMessage" is empty in metadata of ${name} action at ${path}`,
    })),
  );

export const checkMetadata = (local: Local): readonly Finding[] => {
  const { metadata } = local.action;
  const path = quote(local.action.metadataPath);
  const name = quote(metadata.name);
  return [
    ...when(Str.isEmpty(metadata.name), () => ({
      at: local.uses,
      message: `name is required in action metadata ${path}`,
    })),
    ...when(Str.isEmpty(metadata.description), () => ({
      at: local.uses,
      message: `description is required in metadata of ${name} action at ${path}`,
    })),
    ...checkBranding(local, name, path),
    ...checkDeprecations(local, name, path),
    ...checkRuns(local),
  ];
};
