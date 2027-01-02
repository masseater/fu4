import { merge } from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType, ObjectType } from "@r_masseater/fu4-expression-checker/value-types";
import { Option, pipe, Record as Rec } from "effect";

export const elemOf = (type: ExprType): Option.Option<ExprType> => {
  if (type.kind === "array") {
    return Option.some(type.elem);
  }
  return Option.none();
};

export const isObject = (type: ExprType): type is ObjectType => type.kind === "object";

const mergedProp = (object: ObjectType, name: string, type: ExprType): ExprType =>
  Option.match(Rec.get(object.props, name), {
    onNone: () => type,
    onSome: (current) => merge(current)(type),
  });

export const withProp = (object: ObjectType, name: string, type: ExprType): ObjectType => ({
  ...object,
  props: Rec.set(object.props, name, mergedProp(object, name, type)),
});

const includedObject = (type: ExprType): Option.Option<ObjectType> =>
  pipe(elemOf(type), Option.filter(isObject));

const withProps = (base: ObjectType, extra: ObjectType): ObjectType => {
  let out = base;
  for (const [name, prop] of Rec.toEntries(extra.props)) {
    out = withProp(out, name, prop);
  }
  return out;
};

const withoutProp = (object: ObjectType, name: string): ObjectType => ({
  ...object,
  props: Rec.remove(object.props, name),
});

export const expanded = (type: ObjectType): ObjectType => {
  const include = pipe(Rec.get(type.props, "include"), Option.flatMap(includedObject));
  const base = withoutProp(type, "include");
  const merged = Option.match(include, {
    onNone: () => base,
    onSome: (extra) => withProps(base, extra),
  });
  return withoutProp(merged, "exclude");
};
