import { Option, Record as Rec, Redacted } from "effect";

import type { Exchange } from "./transport.ts";

/** @hime5 fu4-github-client.github.api */
const API = "https://api.github.com";

/** @hime5 fu4-github-client.github.api-version */
const API_VERSION = "2022-11-28";

/** @hime5 fu4-github-client.github.question */
export interface Question {
  readonly token: Redacted.Redacted;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly accept: string;
}

export const apiRequest = ({ token, path, query, accept }: Question): Exchange => {
  const url = new URL(`${API}${path}`);
  for (const [name, value] of Rec.toEntries(query)) {
    url.searchParams.set(name, value);
  }
  return {
    method: "GET",
    url: url.href,
    headers: {
      Authorization: `Bearer ${Redacted.value(token)}`,
      "X-GitHub-Api-Version": API_VERSION,
      Accept: accept,
    },
    body: Option.none(),
  };
};
