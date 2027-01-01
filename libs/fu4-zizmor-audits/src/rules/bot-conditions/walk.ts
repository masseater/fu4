import { matchesPattern } from "@r_masseater/fu4-expression-tree/contexts";
import type { ContextExpr, Expr, Literal, Spanned } from "@r_masseater/fu4-expression-tree/model";
import { Array as Arr, Match, Option, String as Str, pipe } from "effect";

import { conditionBare, parseBare } from "#/expressions/index.ts";

type LiteralExpr = Extract<Expr, { readonly type: "literal" }>;

type BinaryExpr = Extract<Expr, { readonly type: "binary" }>;

/** @hime5 fu4-zizmor-audits.bot-conditions.walker */
type Walker = (spanned: Spanned) => Option.Option<Spanned>;

/** @hime5 fu4-zizmor-audits.bot-conditions.name-contexts */
const NAME_CONTEXTS = Arr.map(["github.actor", "github.triggering_actor"], matchesPattern);

/** @hime5 fu4-zizmor-audits.bot-conditions.id-contexts */
const ID_CONTEXTS = Arr.map(["github.actor_id"], matchesPattern);

/** @hime5 fu4-zizmor-audits.bot-conditions.bot-ids */
const BOT_IDS = new Set(["29110", "49699333", "27856297", "29139614"]);

/** @hime5 fu4-zizmor-audits.bot-conditions.bot-suffix */
const BOT_SUFFIX = "[bot]";

const literalText = (literal: Literal): string => {
  if (literal.kind === "string") {
    return literal.value;
  }
  if (literal.kind === "null") {
    return "null";
  }
  return String(literal.value);
};

const anyMatches =
  (tests: readonly ((context: ContextExpr) => boolean)[]) =>
  (context: ContextExpr): boolean =>
    pipe(
      tests,
      Arr.some((test) => test(context)),
    );

const isSpoofable = (context: ContextExpr, literal: Literal): boolean => {
  const text = literalText(literal);
  return (
    (anyMatches(NAME_CONTEXTS)(context) && pipe(text, Str.endsWith(BOT_SUFFIX))) ||
    (anyMatches(ID_CONTEXTS)(context) && BOT_IDS.has(text))
  );
};

const contextOf = (spanned: Spanned): Option.Option<ContextExpr> =>
  Option.liftPredicate(spanned.expr, (expr): expr is ContextExpr => expr.type === "context");

const literalOf = (spanned: Spanned): Option.Option<Literal> =>
  pipe(
    Option.liftPredicate(spanned.expr, (expr): expr is LiteralExpr => expr.type === "literal"),
    Option.map((expr) => expr.literal),
  );

const spoofPair = (context: Spanned, literal: Spanned): Option.Option<boolean> =>
  pipe(contextOf(context), Option.zipWith(literalOf(literal), isSpoofable));

const sides =
  (walk: Walker) =>
  ({ lhs, rhs }: BinaryExpr): Option.Option<Spanned> =>
    Option.orElse(walk(lhs), () => walk(rhs));

const equality =
  (walk: Walker) =>
  (spanned: Spanned) =>
  (expr: BinaryExpr): Option.Option<Spanned> => {
    const { lhs, rhs } = expr;
    if (Option.isNone(contextOf(lhs)) && Option.isNone(contextOf(rhs))) {
      return Option.none();
    }
    return pipe(
      spoofPair(lhs, rhs),
      Option.orElse(() => spoofPair(rhs, lhs)),
      Option.match({
        onNone: () => sides(walk)(expr),
        onSome: (spoofable) => Option.liftPredicate(spanned, () => spoofable),
      }),
    );
  };

const walk: Walker = (spanned) =>
  Match.value(spanned.expr).pipe(
    Match.discriminatorsExhaustive("type")({
      literal: Option.none<Spanned>,
      star: Option.none<Spanned>,
      identifier: Option.none<Spanned>,
      call: (expr) => Arr.findFirst(expr.args, walk),
      context: (expr) => Arr.findFirst(expr.parts, walk),
      index: (expr) => walk(expr.inner),
      not: (expr) => walk(expr.inner),
      binary: (expr) => {
        if (expr.op === "eq") {
          return equality(walk)(spanned)(expr);
        }
        return sides(walk)(expr);
      },
    }),
  );

/** @hime5 fu4-zizmor-audits.bot-conditions.actor */
export interface Actor {
  readonly raw: string;
  readonly named: boolean;
}

const actorOf = (spanned: Spanned): Option.Option<Actor> =>
  pipe(
    contextOf(spanned),
    Option.filter(anyMatches([...NAME_CONTEXTS, ...ID_CONTEXTS])),
    Option.map((context) => ({
      raw: spanned.origin.raw,
      named: anyMatches(NAME_CONTEXTS)(context),
    })),
  );

const comparedActor = ({ expr }: Spanned): Option.Option<Actor> => {
  if (expr.type !== "binary") {
    return Option.none();
  }
  return Option.orElse(actorOf(expr.lhs), () => actorOf(expr.rhs));
};

/** @hime5 fu4-zizmor-audits.bot-conditions.spoof */
export interface Spoof {
  readonly raw: string;
  readonly actor: Option.Option<Actor>;
}

export const spoofsIn = (raw: string): readonly Spoof[] =>
  pipe(
    parseBare(conditionBare(raw)),
    Option.flatMap(walk),
    Option.map((expr) => ({ raw: expr.origin.raw, actor: comparedActor(expr) })),
    Option.toArray,
  );
