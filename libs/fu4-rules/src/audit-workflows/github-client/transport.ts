import type { Option } from "effect";

import type { GitHubEffect } from "#/audit-workflows/github.ts";

/** @hime5 fu4-rules.transport.exchange */
export interface Exchange {
  readonly method: "GET" | "POST";
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Option.Option<{ readonly bytes: Uint8Array; readonly type: string }>;
}

/** @hime5 fu4-rules.transport.reply */
export interface Reply {
  readonly status: number;
  readonly bytes: Uint8Array;
}

/** @hime5 fu4-rules.transport.transport */
export type Transport = (exchange: Exchange) => GitHubEffect<Reply>;

/** @hime5 fu4-rules.transport.user-agent */
export const AGENT = "fu4-rules";
