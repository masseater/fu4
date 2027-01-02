import { quote } from "@r_masseater/fu4-rule-kit/text";
import { isBefore } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { EventFilter } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe } from "effect";

/** @hime5 fu4-actionlint-rules.trigger-rules.exclusive */
export interface Exclusive {
  readonly filter: EventFilter | undefined;
  readonly ignore: EventFilter | undefined;
  readonly available: readonly string[];
}

/** @hime5 fu4-actionlint-rules.trigger-rules.named-alone */
const NAMED_ALONE = 1;

/** @hime5 fu4-actionlint-rules.trigger-rules.event-noun */
const NOUN: Readonly<Record<string, string>> = { true: "event", false: "events" };

const laterOf = (left: Text, right: Text): Text => {
  if (isBefore(left, right)) {
    return right;
  }
  return left;
};

const filled = (filter: EventFilter | undefined): Option.Option<EventFilter> =>
  Option.filter(Option.fromNullishOr(filter), (found) => Arr.isReadonlyArrayNonEmpty(found.values));

const checkBoth = (hook: string, exclusive: Exclusive): readonly Finding[] =>
  pipe(
    Option.all([filled(exclusive.filter), filled(exclusive.ignore)]),
    Option.toArray,
    Arr.map(([filter, ignore]) => ({
      at: laterOf(filter.name, ignore.name),
      message: `both ${quote(filter.name.value)} and ${quote(ignore.name.value)} filters cannot be used for the same event ${quote(hook)}. note: use '!' to negate patterns`,
    })),
  );

export const checkExclusive =
  (hook: string): Check<Exclusive> =>
  (exclusive) => {
    if (Arr.contains(exclusive.available, hook)) {
      return checkBoth(hook, exclusive);
    }
    const noun = NOUN[String(exclusive.available.length <= NAMED_ALONE)];
    return pipe(
      [filled(exclusive.filter), filled(exclusive.ignore)],
      Arr.getSomes,
      Arr.map(({ name }) => ({
        at: name,
        message: `${quote(name.value)} filter is not available for ${hook} event. it is only for ${Arr.join(exclusive.available, ", ")} ${noun}`,
      })),
    );
  };
