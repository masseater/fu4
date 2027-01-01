import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { BASH_NODE, descendants, isType, parentOf } from "@r_masseater/fu4-rule-kit/syntax";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import type { Finding } from "#/findings/index.ts";
import { hasError, isBroken, keywordOf } from "#/nodes/index.ts";

import { refusedByBash } from "./refusal.ts";
import type { Unreadable } from "./refusal.ts";

/** @hime5 fu4-bash-checks.reading.token */
interface Token {
  readonly name: string;
  readonly node: SyntaxNode;
}

/** @hime5 fu4-bash-checks.reading.frame */
interface Frame extends Token {
  readonly closer: string;
  readonly branches: boolean;
}

/** @hime5 fu4-bash-checks.reading.single-quote */
const SINGLE_QUOTE = "'";

/** @hime5 fu4-bash-checks.reading.here-document */
const HERE_DOCUMENT = "heredoc_start";

/** @hime5 fu4-bash-checks.reading.here-document-end */
const HERE_DOCUMENT_END = "heredoc_end";

/** @hime5 fu4-bash-checks.reading.case */
const CASE = "case";

/** @hime5 fu4-bash-checks.reading.then */
const THEN = "then";

/** @hime5 fu4-bash-checks.reading.elif */
const ELIF = "elif";

/** @hime5 fu4-bash-checks.reading.else */
const ELSE = "else";

/** @hime5 fu4-bash-checks.reading.fi */
const FI = "fi";

/** @hime5 fu4-bash-checks.reading.loop */
const LOOP = ["done", "do"];

/** @hime5 fu4-bash-checks.reading.closers */
const CLOSERS: Readonly<Record<string, readonly string[]>> = {
  if: [FI, THEN],
  for: LOOP,
  select: LOOP,
  while: LOOP,
  until: LOOP,
  [CASE]: ["esac"],
  [HERE_DOCUMENT]: [HERE_DOCUMENT_END],
  "{": ["}"],
  "(": [")"],
  "$(": [")"],
  "<(": [")"],
  ">(": [")"],
  "((": ["))"],
  "$((": ["))"],
  "${": ["}"],
  "[": ["]"],
  "[[": ["]]"],
  [SINGLE_QUOTE]: [SINGLE_QUOTE],
  '"': ['"'],
  "`": ["`"],
};

/** @hime5 fu4-bash-checks.reading.closing */
const CLOSING = new Set([ELIF, ELSE, ...Arr.flatten(Rec.values(CLOSERS))]);

/** @hime5 fu4-bash-checks.reading.enclosures */
const ENCLOSURES: Readonly<Record<string, string>> = {
  [SINGLE_QUOTE]: "single quote",
  '"': "double quote",
  "`": "backquote",
  [HERE_DOCUMENT]: "here-document",
};

/** @hime5 fu4-bash-checks.reading.word */
const WORD = /^(?:[a-z]+|[{}])$/u;

/** @hime5 fu4-bash-checks.reading.one */
const ONE = 1;

const isKeyword = (text: string): boolean =>
  WORD.test(text) && (CLOSING.has(text) || Rec.has(CLOSERS, text));

const isLeaf = (node: SyntaxNode): boolean => Arr.isReadonlyArrayEmpty(node.children);

const isCommandKeyword = (node: SyntaxNode): boolean =>
  node.type === "word" &&
  isKeyword(node.text) &&
  Option.exists(parentOf(node), isType("command_name"));

const nameOf = (node: SyntaxNode): Option.Option<string> => {
  if (node.isMissing || !isLeaf(node)) {
    return Option.none();
  }
  if (node.isError && Str.includes(SINGLE_QUOTE)(node.text)) {
    return Option.some(SINGLE_QUOTE);
  }
  if (isCommandKeyword(node)) {
    return Option.some(node.text);
  }
  return Option.liftPredicate(
    node.type,
    () => !node.named || isType(HERE_DOCUMENT, HERE_DOCUMENT_END)(node),
  );
};

const tokenOf = (node: SyntaxNode): Option.Option<Token> =>
  pipe(
    nameOf(node),
    Option.map((name) => ({ name, node })),
  );

const unexpected = (node: SyntaxNode): Unreadable => ({
  start: node.start,
  reason: `${quote(node.text)} is not expected here`,
});

const unclosed = ({ name, closer, node }: Frame): Unreadable => ({
  start: node.start,
  reason: Option.match(Rec.get(ENCLOSURES, name), {
    onNone: () => `${quote(closer)} is missing for this ${quote(name)}`,
    onSome: (enclosure) => `this ${enclosure} is not closed`,
  }),
});

const awaits =
  (name: string) =>
  (frame: Frame): boolean => {
    if (name === ELIF || name === ELSE) {
      return frame.branches;
    }
    return frame.closer === name;
  };

const continued = (top: Frame, token: Token): Option.Option<readonly Frame[]> => {
  if (top.name === CASE && token.name === ")") {
    return Option.some([top]);
  }
  if (!awaits(token.name)(top)) {
    return Option.none();
  }
  if (token.name === ELIF) {
    return Option.some([top, { ...token, closer: THEN, branches: false }]);
  }
  if (token.name === ELSE) {
    return Option.some([{ ...top, branches: false }]);
  }
  return Option.some([]);
};

const opened = (token: Token): Option.Option<readonly Frame[]> =>
  pipe(
    Rec.get(CLOSERS, token.name),
    Option.map(Arr.map((closer) => ({ ...token, closer, branches: closer === FI }))),
  );

const advance = (frames: readonly Frame[], token: Token): Option.Option<readonly Frame[]> =>
  pipe(
    Arr.last(frames),
    Option.flatMap((top) => continued(top, token)),
    Option.map((kept) => [...Arr.dropRight(frames, ONE), ...kept]),
    Option.orElse(() =>
      pipe(
        opened(token),
        Option.map((added) => [...frames, ...added]),
      ),
    ),
    Option.orElse(() => Option.liftPredicate(frames, () => !CLOSING.has(token.name))),
  );

const unmatched = (frames: readonly Frame[], { name, node }: Token): Unreadable =>
  pipe(
    Arr.last(frames),
    Option.filter((top) => !WORD.test(top.name) || pipe(frames, Arr.some(awaits(name)))),
    Option.match({ onNone: () => unexpected(node), onSome: unclosed }),
  );

const unbalancedIn = (nodes: readonly SyntaxNode[]): Option.Option<Unreadable> => {
  let frames: readonly Frame[] = [];
  for (const token of pipe(nodes, Arr.map(tokenOf), Arr.getSomes)) {
    const next = advance(frames, token);
    if (Option.isNone(next)) {
      return Option.some(unmatched(frames, token));
    }
    frames = next.value;
  }
  return Option.map(Arr.last(frames), unclosed);
};

const missing = (node: SyntaxNode): Unreadable => {
  const { start, type } = node;
  if (!node.named) {
    return { start, reason: `${quote(type)} is missing here` };
  }
  if (Option.exists(parentOf(node), isType("command_name"))) {
    return { start, reason: "a command is missing here" };
  }
  return { start, reason: "a word is missing here" };
};

/** @hime5 fu4-bash-checks.reading.leads */
const LEADS = /^(?:[a-z]+|\{|&?[<>].*)$/u;

const misread = (node: SyntaxNode): Unreadable => {
  const { start, text } = node;
  if (CLOSING.has(text) || !LEADS.test(text)) {
    return unexpected(node);
  }
  return { start, reason: `something after this ${quote(text)} is wrong` };
};

const broken = (node: SyntaxNode): Unreadable => {
  if (node.isMissing) {
    return missing(node);
  }
  return pipe(
    descendants(node),
    Arr.findFirst((each) => isLeaf(each) && Str.isNonEmpty(Str.trim(each.text))),
    Option.getOrElse(() => node),
    misread,
  );
};

/** @hime5 fu4-bash-checks.reading.starts-body */
const startsBody = isType(THEN, ELSE, "do", "{", "(");

/** @hime5 fu4-bash-checks.reading.ends-body */
const endsBody = isType("elif_clause", "else_clause", FI, "done", "}", ")");

const emptyBody = (node: SyntaxNode): Option.Option<Unreadable> => {
  const children = pipe(
    node.children,
    Arr.filter((child) => child.type !== BASH_NODE.comment),
  );
  return pipe(
    Arr.findFirstIndex(children, startsBody),
    Option.filter((index) =>
      pipe(Arr.get(children, index + ONE), Option.match({ onNone: () => true, onSome: endsBody })),
    ),
    Option.flatMap((index) => Arr.get(children, index)),
    Option.map(({ start, text }) => ({
      start,
      reason: `a command is missing after this ${quote(text)}`,
    })),
  );
};

const isIndented = (operator: string, indentation: string): boolean => {
  if (operator === "<<-") {
    return Str.includes(" ")(indentation);
  }
  return Str.isNonEmpty(indentation);
};

const indentedEnd = (node: SyntaxNode): Option.Option<Unreadable> =>
  pipe(
    node.children,
    Arr.findFirst(isType(HERE_DOCUMENT_END)),
    Option.filter(({ start }) =>
      pipe(
        node.text,
        Str.takeLeft(start - node.start),
        Str.split("\n"),
        Arr.lastNonEmpty,
        (indentation) => isIndented(keywordOf(node), indentation),
      ),
    ),
    Option.map(({ start, text }) => ({
      start,
      reason: `${quote(text)} does not end the here-document because it is indented`,
    })),
  );

const calledLikeFunction = (node: SyntaxNode): Option.Option<Unreadable> =>
  pipe(
    node.children,
    Arr.findFirst(isType("subshell")),
    Option.flatMap(({ children }) => Arr.head(children)),
    Option.map(unexpected),
  );

const outsideCase = (node: SyntaxNode): Option.Option<Unreadable> =>
  pipe(
    Option.some(node),
    Option.filter(() => !Option.exists(parentOf(node), isType("case_item"))),
    Option.map(unexpected),
  );

/** @hime5 fu4-bash-checks.reading.lenient */
const LENIENT: Readonly<Record<string, (node: SyntaxNode) => Option.Option<Unreadable>>> = {
  if_statement: emptyBody,
  elif_clause: emptyBody,
  else_clause: emptyBody,
  do_group: emptyBody,
  compound_statement: emptyBody,
  subshell: emptyBody,
  heredoc_redirect: indentedEnd,
  command: calledLikeFunction,
  ";;": outsideCase,
};

const refusedOf = (node: SyntaxNode): Option.Option<Unreadable> =>
  pipe(
    Rec.get(LENIENT, node.type),
    Option.flatMap((read) => read(node)),
  );

const describedIn = (root: SyntaxNode): Option.Option<Unreadable> => {
  const nodes = descendants(root);
  if (hasError(root)) {
    return pipe(
      unbalancedIn(nodes),
      Option.orElse(() => pipe(nodes, Arr.findFirst(isBroken), Option.map(broken))),
    );
  }
  if (pipe(nodes, Arr.some(isCommandKeyword))) {
    return unbalancedIn(nodes);
  }
  return pipe(nodes, Arr.map(refusedOf), Arr.getSomes, Arr.head);
};

export const unreadableIn = (source: string, root: SyntaxNode): Option.Option<Unreadable> =>
  pipe(
    refusedByBash(source),
    Option.map((refused) => Option.getOrElse(describedIn(root), () => refused)),
  );

export const soundIn = (root: SyntaxNode, findings: readonly Finding[]): readonly Finding[] => {
  const cut = pipe(
    root.children,
    Arr.findFirst(hasError),
    Option.match({ onNone: () => root.start, onSome: ({ start }) => start }),
  );
  return pipe(
    findings,
    Arr.filter(({ start }) => start < cut),
  );
};
