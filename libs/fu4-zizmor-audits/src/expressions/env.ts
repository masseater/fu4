import type { EnvValue } from "@r_masseater/fu4-zizmor-documents/env";
import { String as Str } from "effect";

export const csharpBool = (value: EnvValue): boolean => {
  if (value.type === "boolean") {
    return value.value;
  }
  return value.type === "string" && Str.toLowerCase(Str.trim(value.value)) === "true";
};
