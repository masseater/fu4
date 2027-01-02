import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Option, pipe } from "effect";
import { array, constant, constantFrom, oneof, record } from "fast-check";

import { isWeakKeygen } from "./weak-keygen.ts";

/** @hime5 fu4-zizmor-audits.test.weak-keygen.runs */
const RUNS = 400;

/** @hime5 fu4-zizmor-audits.test.weak-keygen.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-zizmor-audits.test.weak-keygen.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-zizmor-audits.test.weak-keygen.given-option */
interface GivenOption {
  readonly flag: string;
  readonly value: string;
}

/** @hime5 fu4-zizmor-audits.test.weak-keygen.given */
interface Given {
  readonly name: string;
  readonly options: readonly GivenOption[];
}

/** @hime5 fu4-zizmor-audits.test.weak-keygen.option-arbitrary */
const option = oneof(
  record({
    flag: constant("-t"),
    value: constantFrom("rsa", "dsa", "ecdsa", "ecdsa-sk", "ed25519", "ed25519-sk", "x"),
  }),
  record({
    flag: constant("-b"),
    value: constantFrom("256", "383", "384", "2048", "3071", "3072", "4096", "many"),
  }),
  record({ flag: constant("-N"), value: constant("") }),
);

/** @hime5 fu4-zizmor-audits.test.weak-keygen.unspecified */
const UNSPECIFIED = "unspecified";

/** @hime5 fu4-zizmor-audits.test.weak-keygen.weak-lengths */
const WEAK_LENGTHS: Readonly<Record<string, readonly string[]>> = {
  rsa: ["256", "383", "384", "2048", "3071"],
  dsa: [UNSPECIFIED, "256", "383", "384", "2048", "3071", "3072", "4096", "many"],
  ecdsa: ["256", "383"],
  "ecdsa-sk": ["256", "383"],
  ed25519: [UNSPECIFIED],
  "ed25519-sk": [UNSPECIFIED],
};

const lastOf = ({ options }: Given, flag: string): string =>
  pipe(
    options,
    Arr.findLast((each) => each.flag === flag),
    Option.match({ onNone: () => UNSPECIFIED, onSome: (each) => each.value }),
  );

const isWeak = (given: Given): boolean => {
  const lengths = WEAK_LENGTHS[lastOf(given, "-t")] ?? [];
  return given.name === "ssh-keygen" && Arr.contains(lengths, lastOf(given, "-b"));
};

oracleProperty<Given, readonly Observation[]>({
  id: "fu4-rules.weak-keygen.weak-keys",
  owns: ["src/rules/step-commands/weak-keygen.ts#isWeakKeygen"],
  law: {
    statement:
      "ssh-keygen makes a weak key when the last -t and -b ask for RSA under 3072 bits, ECDSA under 384 bits, DSA, or Ed25519 without a length. A length that is not a number makes no key weak.",
    authority: "https://docs.zizmor.sh/audits/#weak-keygen",
    limits: "Each option is followed by its value.",
  },
  histories: {
    arbitrary: record({
      name: constantFrom("ssh-keygen", "ssh-keygen", "ssh-keygen", "ssh-keyscan"),
      options: array(option, { maxLength: 5 }),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (given) => [{ checkpoint: "weak", value: isWeak(given) }],
  driver: ({ name, options }, observe) => {
    const args = pipe(
      options,
      Arr.flatMap(({ flag, value }) => [flag, value]),
    );
    observe("weak", isWeakKeygen(name)(args));
  },
  check: (_given, observations, expected) =>
    differs("weak", "weak key", observations, expected) ?? pass,
});
