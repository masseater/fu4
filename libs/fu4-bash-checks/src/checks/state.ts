import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";

import type { CodeName } from "#/codes/index.ts";
import type { Finding } from "#/findings/index.ts";
import type { Write } from "#/nodes/index.ts";

/** @hime5 fu4-bash-checks.checks.state */
export interface State {
  readonly cleanReads: ReadonlySet<number>;
  readonly associative: ReadonlySet<string>;
  readonly add: (finding: Finding) => void;
  readonly assign: (finding: Finding) => void;
  readonly use: (name: string) => void;
  readonly write: (write: Write) => void;
}

/** @hime5 fu4-bash-checks.checks.at */
export interface At {
  readonly state: State;
  readonly code: CodeName;
}

type Place = Pick<SyntaxNode, "start">;

export const findingAt =
  (code: CodeName) =>
  ({ start }: Place, subject: string): Finding => ({ code, start, subject });

export const report =
  (at: At) =>
  (place: Place): void => {
    at.state.add(findingAt(at.code)(place, ""));
  };
