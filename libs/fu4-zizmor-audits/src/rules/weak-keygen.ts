import { Array as Arr, Option, pipe } from "effect";

import type { Audit, AuditContext, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  hidden,
  primary,
  severity,
  withKeys,
  withinAt,
} from "#/findings/index.ts";
import { is, matchingCommands, stepCommands, take } from "#/scripts/index.ts";
import type { StepView } from "#/views/index.ts";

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

/** @hime5 fu4-zizmor-audits.rules.option-value-size */
const VALUE = 1;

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
    return keyOptions(updated)(Arr.drop(rest, VALUE));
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

const check = (step: StepView, context: AuditContext): Drafts =>
  pipe(
    stepCommands(keygenCommands)(context.parseScript)(step),
    Arr.map((command) =>
      pipe(
        finding(meta),
        severity(SEVERITY.high),
        confidence(SEVERITY.high),
        at(hidden(step.location)),
        at(step.locationWithGrip),
        atPath(
          step.location,
          primary,
          withKeys("run"),
          withinAt(command.start)(command.text),
          annotated("performs weak key generation here"),
        ),
      ),
    ),
  );

/** @hime5 fu4-zizmor-audits.rules.weak-keygen-audit */
export const weakKeygen: Audit = { ...meta, step: check, compositeStep: check };
