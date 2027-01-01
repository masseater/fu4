/** @hime5 fu4-zizmor-documents.env.env-value */
export type EnvValue =
  | { readonly type: "string"; readonly value: string }
  | { readonly type: "number"; readonly value: number }
  | { readonly type: "boolean"; readonly value: boolean };

export const displayEnv = (value: EnvValue): string => String(value.value);
