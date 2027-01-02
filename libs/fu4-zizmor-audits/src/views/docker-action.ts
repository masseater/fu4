import { rootLocation, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

export const dockerLocation: SymbolicLocation = withKeys("runs")(rootLocation("this action"));
