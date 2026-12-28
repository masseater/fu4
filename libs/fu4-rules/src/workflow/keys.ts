import keys from "#/upstream/keys.json" with { type: "json" };

export type Section = keyof typeof keys;

/** @hime5 fu4-rules.keys.sections */
export const KEYS: Readonly<Record<Section, readonly string[]>> = keys;
