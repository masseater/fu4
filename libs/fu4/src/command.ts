import { commandOf } from "@r_masseater/vpa/run";

import { fu4 } from "./index.ts";

/**
 * @hime5 fu4.command
 * @internal
 */
export const command: ReturnType<typeof commandOf> = commandOf(fu4());
