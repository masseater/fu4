import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";
import { forEachChild, parse } from "unbash";
import type { Command, SyntaxNode as BashNode } from "unbash";

/** @hime5 fu4-bash-checks.reading.unreadable */
export interface Unreadable {
  readonly start: number;
  readonly reason: string;
}

/** @hime5 fu4-bash-checks.reading.parenthesis */
const PARENTHESIS = "(";

const childrenOf = (node: BashNode): readonly BashNode[] => {
  const children: BashNode[] = [];
  forEachChild(node, (child) => {
    children.push(child);
  });
  return children;
};

/** @hime5 fu4-bash-checks.reading.span */
interface Span {
  readonly from: number;
  readonly to: number;
}

const gapsOf = (command: Command): readonly Span[] => {
  let from = command.pos;
  const gaps: Span[] = [];
  for (const { pos, end } of childrenOf(command)) {
    gaps.push({ from, to: pos });
    from = end;
  }
  return gaps;
};

const afterCommand = (source: string, { end }: Command): Option.Option<number> =>
  pipe(
    Str.slice(end)(source),
    Str.search(/[^ \t]/u),
    Option.map((offset) => end + offset),
    Option.filter((at) => Str.startsWith(PARENTHESIS, at)(source)),
  );

const strayParenthesis = (source: string, command: Command): Option.Option<Unreadable> =>
  pipe(
    gapsOf(command),
    Arr.findFirst(({ from, to }) =>
      pipe(
        Str.slice(from, to)(source),
        Str.indexOf(PARENTHESIS),
        Option.map((offset) => from + offset),
      ),
    ),
    Option.orElse(() => afterCommand(source, command)),
    Option.map((start) => ({ start, reason: `${quote(PARENTHESIS)} is not expected here` })),
  );

const openTest = (command: Command): Option.Option<Unreadable> =>
  pipe(
    Option.fromNullishOr(command.name),
    Option.filter(({ value }) => value === "["),
    Option.filter(
      () =>
        !pipe(
          command.suffix,
          Arr.findLast((each) => each.type === "Word"),
          Option.exists(({ value }) => value === "]"),
        ),
    ),
    Option.map(({ pos }) => ({
      start: pos,
      reason: `${quote("]")} is missing for this ${quote("[")}`,
    })),
  );

const leftOpen = (source: string, node: BashNode): Option.Option<Unreadable> => {
  if (node.type === "HereDoc" && Predicate.isUndefined(node.closing)) {
    return Option.some({ start: node.pos, reason: "this here-document is not closed" });
  }
  if (node.type === "Command") {
    return Option.orElse(strayParenthesis(source, node), () => openTest(node));
  }
  return Option.none();
};

const firstLeftOpen = (source: string, node: BashNode): Option.Option<Unreadable> =>
  pipe(
    leftOpen(source, node),
    Option.orElse(() =>
      pipe(
        childrenOf(node),
        Arr.filter((child) => child.type !== "Script" || Predicate.isUndefined(child.source)),
        Arr.map((child) => firstLeftOpen(source, child)),
        Arr.getSomes,
        Arr.head,
      ),
    ),
  );

export const refusedByBash = (source: string): Option.Option<Unreadable> => {
  const script = parse(source);
  return pipe(
    Option.fromNullishOr(script.errors),
    Option.flatMap(Arr.head),
    Option.map(({ pos, message }) => ({ start: pos, reason: message })),
    Option.orElse(() => firstLeftOpen(source, script)),
  );
};
