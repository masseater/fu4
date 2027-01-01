import keys from "@r_masseater/fu4-github-data/github/keys.json" with { type: "json" };

export type Section = keyof typeof keys;

/** @hime5 fu4-workflow-model.decoding.sections */
export const KEYS: Readonly<Record<Section, readonly string[]>> = keys;
