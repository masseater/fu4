import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { SCHEDULE_KEY } from "@r_masseater/fu4-rule-kit/keys";
import { isNull } from "@r_masseater/fu4-rule-kit/yaml";
import { DISPATCH_INPUT_TYPE } from "@r_masseater/fu4-workflow-model/model";
import { Array as Arr, Option, Record as Rec, Result, Struct, pipe } from "effect";

import {
  boolean,
  defaulted,
  literal,
  map,
  missing,
  nodeAt,
  optional,
  record,
  required,
  sequence,
  string,
  struct,
  unit,
  untagged,
} from "#/decoding/index.ts";
import type { Decoder, Fields, Mistake } from "#/decoding/index.ts";
import { envValue } from "#/field-decoding/index.ts";

import type { EventBody, Trigger } from "./model.ts";
import { noStrings, strings } from "./strings.ts";

export const BARE_EVENT = Struct.omit(EVENT, ["schedule"]);

const BARE_EVENTS = Rec.values(BARE_EVENT);

/** @hime5 fu4-zizmor-documents.workflow.events */
const EVENTS = new Set<string>([...BARE_EVENTS, EVENT.schedule]);

const typesOf = struct((fields) => defaulted("types")(strings)(noStrings)(fields));

const sequenceString = sequence(string);

const imageVersion = struct((fields) =>
  Result.all([
    required("names")(sequenceString)(fields),
    required("versions")(sequenceString)(fields),
  ]),
);

const workflowRun = struct((fields) =>
  Result.flatMap(required("workflows")(sequence(string))(fields), () => typesOf(fields.node)),
);

const cron = sequence(
  struct((fields) =>
    Result.all([
      required(SCHEDULE_KEY.cron)(string)(fields),
      optional(SCHEDULE_KEY.timezone)(string)(fields),
    ]),
  ),
);

const described = (
  fields: Fields,
): Result.Result<readonly [Option.Option<string>, boolean], Mistake> =>
  Result.all([
    optional("description")(string)(fields),
    defaulted("required")(boolean)(() => false)(fields),
  ]);

const callInput = struct((fields) =>
  Result.gen(function* decode() {
    yield* described(fields);
    const type = yield* required("type")(literal(["boolean", "number", "string"]))(fields);
    return type;
  }),
);

const callOutput = struct((fields) =>
  Result.gen(function* decode() {
    yield* optional("description")(string)(fields);
    const value = yield* required("value")(string)(fields);
    return value;
  }),
);

const callSecret = struct(described);

export const nullAsTrue = map(unit)(() => true);

const callSecrets = record(untagged<unknown>(unit, callSecret));

const callInputs = record(callInput);

const callOutputs = record(callOutput);

const emptyMap = <Key, Value>(): ReadonlyMap<Key, Value> => new Map();

const workflowCall = struct((fields) =>
  Result.all([
    defaulted("inputs")(callInputs)(emptyMap)(fields),
    defaulted("outputs")(callOutputs)(emptyMap)(fields),
    defaulted("secrets")(callSecrets)(emptyMap)(fields),
  ]),
);

/** @hime5 fu4-zizmor-documents.workflow.dispatch-input-types */
const DISPATCH_INPUT_TYPES = Rec.values(Struct.omit(DISPATCH_INPUT_TYPE, ["none"]));

const dispatchInput = struct((fields) =>
  Result.gen(function* decode() {
    yield* described(fields);
    yield* defaulted("type")(literal(DISPATCH_INPUT_TYPES))(() => DISPATCH_INPUT_TYPE.string)(
      fields,
    );
    yield* defaulted("options")(sequence(envValue))(() => [])(fields);
    return true;
  }),
);

const workflowDispatch = struct((fields) => optional("inputs")(record(dispatchInput))(fields));

/** @hime5 fu4-zizmor-documents.workflow.event-bodies */
const BODIES: Readonly<Record<string, Decoder<unknown>>> = {
  image_version: imageVersion,
  workflow_run: workflowRun,
  schedule: cron,
  workflow_call: workflowCall,
  workflow_dispatch: workflowDispatch,
};

const eventBody =
  (name: string): Decoder<EventBody> =>
  (node) => {
    if (isNull(node)) {
      return Result.succeed({ type: "default" });
    }
    const decoder = Option.getOrElse(Option.fromNullishOr(BODIES[name]), () => typesOf);
    return Result.map(decoder(node), () => ({ type: "body", node }));
  };

const namedBody =
  (fields: Fields) =>
  (name: string): Result.Result<readonly [string, EventBody], Mistake> =>
    pipe(
      Result.fromOption(nodeAt(fields)(name), () => missing(fields.node, name)),
      Result.flatMap(eventBody(name)),
      Result.map((body) => [name, body] as const),
    );

const eventsOf = (
  fields: Fields,
): Result.Result<readonly (readonly [string, EventBody])[], Mistake> =>
  pipe(
    Arr.fromIterable(fields.entries.keys()),
    Arr.filter((name) => EVENTS.has(name)),
    Arr.map(namedBody(fields)),
    Result.all,
  );

const mappingTrigger: Decoder<Trigger> = struct((fields) =>
  Result.map(eventsOf(fields), (events) => ({
    events: new Map(events),
    syntax: { type: "mapping" },
  })),
);

const bareEvent = literal(BARE_EVENTS);

const bareTrigger = (names: readonly string[], syntax: Trigger["syntax"]): Trigger => ({
  events: new Map(
    pipe(
      names,
      Arr.map((name) => [name, { type: "default" } as const]),
    ),
  ),
  syntax,
});

export const trigger: Decoder<Trigger> = untagged<Trigger>(
  mappingTrigger,
  map(bareEvent)((name) => bareTrigger([name], { type: "scalar" })),
  map(sequence(bareEvent))((names) => bareTrigger(names, { type: "sequence", events: names })),
);
