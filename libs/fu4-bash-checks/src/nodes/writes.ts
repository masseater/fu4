import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldsOf } from "@r_masseater/fu4-rule-kit/syntax";
import { groupOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { BASH_NODE } from "./bash-node.ts";
import { argumentsOf, commandNameOf } from "./command-name.ts";
import { letWrites } from "./let.ts";
import { IDENTIFIER } from "./write.ts";
import type { Write } from "./write.ts";

/** @hime5 fu4-bash-checks.nodes.last-option */
const LAST_OPTION = 1;

/** @hime5 fu4-bash-checks.nodes.option-value */
const OPTION_VALUE = 1;

/** @hime5 fu4-bash-checks.nodes.variable-operand */
const VARIABLE_OPERAND = 1;

/** @hime5 fu4-bash-checks.nodes.descriptor */
const DESCRIPTOR = /^\{(?<name>[A-Za-z_]\w*)\}$/u;

/** @hime5 fu4-bash-checks.nodes.option-cluster */
const CLUSTER = /^-[A-Za-z]+$/u;

/** @hime5 fu4-bash-checks.nodes.read-options-with-value */
const READ_OPTIONS_WITH_VALUE = new Set(["-d", "-i", "-n", "-N", "-p", "-t", "-u"]);

/** @hime5 fu4-bash-checks.nodes.mapfile-options-with-value */
const MAPFILE_OPTIONS_WITH_VALUE = new Set(["-d", "-n", "-O", "-s", "-u", "-C", "-c"]);

const isIdentifier = (node: SyntaxNode): boolean =>
  node.type === BASH_NODE.word && IDENTIFIER.test(node.text);

const takesNext =
  (withValue: ReadonlySet<string>) =>
  (text: string): boolean =>
    CLUSTER.test(text) && withValue.has(`-${Str.takeRight(LAST_OPTION)(text)}`);

const operands = (args: readonly SyntaxNode[], withValue: ReadonlySet<string>): SyntaxNode[] => {
  const found: SyntaxNode[] = [];
  let skip = false;
  for (const arg of args) {
    if (skip) {
      skip = false;
    } else if (takesNext(withValue)(arg.text)) {
      skip = true;
    } else if (!Str.startsWith("-")(arg.text)) {
      found.push(arg);
    }
  }
  return found;
};

const lastOperand = (args: readonly SyntaxNode[]): readonly SyntaxNode[] =>
  pipe(Arr.last(operands(args, MAPFILE_OPTIONS_WITH_VALUE)), Option.toArray);

const after = (args: readonly SyntaxNode[], flag: string): readonly SyntaxNode[] =>
  pipe(
    Arr.findFirstIndex(args, (arg) => arg.text === flag),
    Option.flatMap((index) => Arr.get(args, index + OPTION_VALUE)),
    Option.toArray,
  );

/** @hime5 fu4-bash-checks.nodes.writers */
const WRITERS: Readonly<Record<string, (args: readonly SyntaxNode[]) => readonly SyntaxNode[]>> = {
  read: (args) => operands(args, READ_OPTIONS_WITH_VALUE),
  mapfile: lastOperand,
  readarray: lastOperand,
  printf: (args) => after(args, "-v"),
  wait: (args) => after(args, "-p"),
  getopts: (args) => {
    const found = operands(args, new Set());
    return pipe(Arr.get(found, VARIABLE_OPERAND), Option.toArray);
  },
};

const targetsOf = (name: string, args: readonly SyntaxNode[]): readonly SyntaxNode[] =>
  pipe(
    Rec.get(WRITERS, name),
    Option.match({ onNone: () => [], onSome: (targets) => targets(args) }),
  );

const descriptorOf = (node: SyntaxNode): Option.Option<string> =>
  pipe(DESCRIPTOR.exec(node.text), groupOf("name"));

export const commandWrites = (command: SyntaxNode): readonly Write[] => {
  const name = Option.getOrElse(commandNameOf(command), () => "");
  if (name === "let") {
    return letWrites(command);
  }
  const integer = name === "wait";
  const named = pipe(
    targetsOf(name, argumentsOf(command)),
    Arr.filter(isIdentifier),
    Arr.map(({ start, text }): Write => ({ start, name: text, integer, reads: false })),
  );
  const descriptors = pipe(
    fieldsOf("argument")(command),
    Arr.flatMap((node) =>
      pipe(
        descriptorOf(node),
        Option.map((found): Write => ({
          start: node.start,
          name: found,
          integer: true,
          reads: true,
        })),
        Option.toArray,
      ),
    ),
  );
  return [...named, ...descriptors];
};
