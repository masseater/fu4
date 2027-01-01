/** @hime5 fu4-bash-checks.nodes.write */
export interface Write {
  readonly start: number;
  readonly name: string;
  readonly integer: boolean;
  readonly reads: boolean;
}

/** @hime5 fu4-bash-checks.nodes.identifier */
export const IDENTIFIER = /^[A-Za-z_]\w*$/u;
