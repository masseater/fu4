export type LoE<Value> =
  | { readonly type: "expr"; readonly raw: string }
  | { readonly type: "literal"; readonly value: Value };

/** @hime5 fu4-zizmor-documents.literal-or-expression.if */
export type If =
  | { readonly type: "bool"; readonly value: boolean }
  | { readonly type: "expr"; readonly raw: string };

export const literalItems = <Item>(items: LoE<readonly Item[]>): readonly Item[] => {
  if (items.type === "literal") {
    return items.value;
  }
  return [];
};
