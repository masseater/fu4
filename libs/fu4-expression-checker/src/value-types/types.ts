import { Array as Arr, Option, Order, Record as Rec, pipe } from "effect";

/** @hime5 fu4-expression-checker.types.props */
export type Props = Readonly<Record<string, ExprType>>;

/** @hime5 fu4-expression-checker.types.object-type */
export interface ObjectType {
  readonly kind: "object";
  readonly props: Props;
  readonly mapped: Option.Option<ExprType>;
}

/** @hime5 fu4-expression-checker.types.array-type */
export interface ArrayType {
  readonly kind: "array";
  readonly elem: ExprType;
  readonly deref: boolean;
}

/** @hime5 fu4-expression-checker.types.expr-type */
export type ExprType =
  | { readonly kind: "any" }
  | { readonly kind: "null" }
  | { readonly kind: "number" }
  | { readonly kind: "bool" }
  | { readonly kind: "string" }
  | ObjectType
  | ArrayType;

/** @hime5 fu4-expression-checker.types.describe */
export type Describe = (type: ExprType) => string;

/** @hime5 fu4-expression-checker.types.any */
export const ANY: ExprType = { kind: "any" };

export const propertyOf =
  (property: string) =>
  (object: ObjectType): Option.Option<ExprType> =>
    pipe(
      Rec.get(object.props, property),
      Option.orElse(() => object.mapped),
    );

/** @hime5 fu4-expression-checker.types.null */
export const NULL: ExprType = { kind: "null" };

/** @hime5 fu4-expression-checker.types.number-expr */
export const NUMBER_EXPR: ExprType = { kind: "number" };

/** @hime5 fu4-expression-checker.types.bool-expr */
export const BOOL_EXPR: ExprType = { kind: "bool" };

/** @hime5 fu4-expression-checker.types.string-expr */
export const STRING_EXPR: ExprType = { kind: "string" };

/** @hime5 fu4-expression-checker.types.no-props */
const NO_PROPS: Props = Rec.empty();

export const objectOf =
  (props: Props) =>
  (mapped: Option.Option<ExprType>): ObjectType => ({ kind: "object", props, mapped });

export const strict = (props: Props = NO_PROPS): ObjectType => objectOf(props)(Option.none());

export const loose = (props: Props = NO_PROPS): ObjectType => objectOf(props)(Option.some(ANY));

export const mapOf = (elem: ExprType): ObjectType => objectOf(NO_PROPS)(Option.some(elem));

export const arrayOf = (elem: ExprType): ArrayType => ({ kind: "array", elem, deref: false });

export const filteredOf = (elem: ExprType): ArrayType => ({ kind: "array", elem, deref: true });

export const isStrict = (object: ObjectType): boolean => Option.isNone(object.mapped);

export const isLoose = (object: ObjectType): boolean =>
  Option.exists(object.mapped, (mapped) => mapped.kind === "any");

export const sortedNames = (props: Props): readonly string[] =>
  Arr.sort(Rec.keys(props), Order.String);

const describeObject =
  (recurse: Describe) =>
  (object: ObjectType): string =>
    Option.match(object.mapped, {
      onNone: () =>
        `{${pipe(
          sortedNames(object.props),
          Arr.map((name) => `${name}: ${recurse(object.props[name] ?? ANY)}`),
          Arr.join("; "),
        )}}`,
      onSome: (mapped) => {
        if (mapped.kind === "any") {
          return "object";
        }
        return `{string => ${recurse(mapped)}}`;
      },
    });

export const describe: Describe = (type) => {
  if (type.kind === "object") {
    return describeObject(describe)(type);
  }
  if (type.kind === "array") {
    return `array<${describe(type.elem)}>`;
  }
  return type.kind;
};
