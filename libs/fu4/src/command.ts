import { commandOf } from "@r_masseater/vpa/run";

import { fu4 } from "./fu4.ts";

/**
 * @hime5 fu4.command
 * @internal
 */
export const command: ReturnType<typeof commandOf> = commandOf(fu4());
