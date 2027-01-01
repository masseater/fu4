import { Record as Rec } from "effect";

import type { AnyAudit } from "#/auditing/index.ts";

import * as audits from "./audits.ts";

export { undocumentedPermissions } from "./undocumented-permissions.ts";

/** @hime5 fu4-zizmor-audits.rules.audits */
export const AUDITS: readonly AnyAudit[] = Rec.values<string, AnyAudit>(audits);
