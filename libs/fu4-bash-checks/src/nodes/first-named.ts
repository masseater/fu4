import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import type { Option } from "effect";
import { Array as Arr } from "effect";

export const firstNamed = (node: SyntaxNode): Option.Option<SyntaxNode> =>
  Arr.head(node.namedChildren);
