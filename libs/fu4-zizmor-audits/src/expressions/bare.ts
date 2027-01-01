import { Option } from "effect";

import { asBare, extractFenced, extracted } from "./extract.ts";

/** @hime5 fu4-zizmor-audits.expressions.start-offset */
const START = 0;

export const conditionBare = (raw: string): string =>
  Option.match(extractFenced(raw)(START), {
    onNone: () => asBare(extracted(raw)),
    onSome: (found) => asBare(found.expr),
  });
