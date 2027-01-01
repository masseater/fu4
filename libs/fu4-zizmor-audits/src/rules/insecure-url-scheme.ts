import { String as Str, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import { repoLocation } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.insecure-url-scheme-meta */
const meta = {
  ident: "insecure-url-scheme",
  desc: "use of an insecure scheme within a URL",
} as const;

/** @hime5 fu4-zizmor-audits.rules.insecure-schemes */
const INSECURE = new Set(["http", "git"]);

/** @hime5 fu4-zizmor-audits.rules.colon */
const COLON = ":";

/** @hime5 fu4-zizmor-audits.rules.insecure-url-scheme-start */
const START = 0;

const stripColon = (protocol: string): string => {
  if (Str.endsWith(COLON)(protocol)) {
    return Str.slice(START, -COLON.length)(protocol);
  }
  return protocol;
};

/** @hime5 fu4-zizmor-audits.rules.insecure-url-scheme-audit */
export const insecureUrlScheme: Audit = {
  ...meta,
  preCommitRepo: (repo) => {
    if (repo.model.type !== "remote" || repo.model.target.type !== "url") {
      return [];
    }
    const { url: remote } = repo.model.target;
    const scheme = stripColon(remote.protocol);
    if (!INSECURE.has(scheme)) {
      return [];
    }
    const annotation = `repository URL uses an insecure scheme: "${scheme}"`;
    const url = withinText(remote.href);
    return [
      pipe(
        finding(meta),
        confidence(SEVERITY.high),
        severity(SEVERITY.high),
        atPath(repoLocation(repo), primary, withKeys("repo"), annotated(annotation), url),
      ),
    ];
  },
};
