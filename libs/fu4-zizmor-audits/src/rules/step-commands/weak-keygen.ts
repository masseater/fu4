import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { is, matchingCommands, take } from "#/scripts/index.ts";

import { commandDrafts } from "./command-drafts.ts";

/** @hime5 fu4-zizmor-audits.rules.weak-keygen-meta */
const meta = { ident: "weak-keygen", desc: "weak key generation" } as const;

/** @hime5 fu4-zizmor-audits.rules.key-options */
interface KeyOptions {
  readonly type: Option.Option<string>;
  readonly length: Option.Option<string>;
}

/** @hime5 fu4-zizmor-audits.rules.no-options */
const NO_OPTIONS: KeyOptions = { type: Option.none(), length: Option.none() };

/** @hime5 fu4-zizmor-audits.rules.minimum-rsa-bits */
const MINIMUM_RSA_BITS = 3072;

/** @hime5 fu4-zizmor-audits.rules.minimum-ecdsa-bits */
const MINIMUM_ECDSA_BITS = 384;

/** @hime5 fu4-zizmor-audits.rules.option-value */
const OPTION_VALUE = 1;

/** @hime5 fu4-zizmor-audits.rules.bits */
const BITS = /^\+?\d+$/u;

/** @hime5 fu4-zizmor-audits.rules.is-weak */
type IsWeak = (length: Option.Option<string>) => boolean;

const shorterThan =
  (minimum: number): IsWeak =>
  (length) =>
    Option.exists(length, (bits) => BITS.test(bits) && Number(bits) < minimum);

/** @hime5 fu4-zizmor-audits.rules.weak-types */
const WEAK_TYPES: ReadonlyMap<string, IsWeak> = new Map([
  ["rsa", shorterThan(MINIMUM_RSA_BITS)],
  ["dsa", (): boolean => true],
  ["ecdsa", shorterThan(MINIMUM_ECDSA_BITS)],
  ["ecdsa-sk", shorterThan(MINIMUM_ECDSA_BITS)],
  ["ed25519", Option.isNone],
  ["ed25519-sk", Option.isNone],
]);

const withOption =
  (found: KeyOptions) =>
  (option: string, given: Option.Option<string>): KeyOptions => {
    if (option === "-t") {
      return { ...found, type: given };
    }
    return { ...found, length: given };
  };

const keyOptions =
  (found: KeyOptions) =>
  (args: readonly string[]): KeyOptions => {
    const option = take(is("-t", "-b"))(args);
    if (Option.isNone(option)) {
      return found;
    }
    const { value, rest } = option.value;
    const updated = withOption(found)(value, Arr.head(rest));
    return keyOptions(updated)(Arr.drop(rest, OPTION_VALUE));
  };

export const isWeakKeygen =
  (name: string) =>
  (args: readonly string[]): boolean => {
    if (name !== "ssh-keygen") {
      return false;
    }
    const { type, length } = keyOptions(NO_OPTIONS)(args);
    return pipe(
      type,
      Option.flatMap((each) => Option.fromNullishOr(WEAK_TYPES.get(each))),
      Option.exists((isWeak) => isWeak(length)),
    );
  };

export const keygenCommands = matchingCommands((command) =>
  isWeakKeygen(command.name)(command.args),
);

const check = commandDrafts(meta)({
  commands: keygenCommands,
  annotation: "performs weak key generation here",
});

/** @hime5 fu4-zizmor-audits.rules.weak-keygen-audit */
export const weakKeygen: Audit = { ...meta, step: check, compositeStep: check };
