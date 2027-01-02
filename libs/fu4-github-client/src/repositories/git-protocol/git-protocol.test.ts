import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Option, Record as Rec, Result, String as Str, pipe } from "effect";
import { array, constant, constantFrom, oneof, record, string } from "fast-check";

import { lsRefsRequest, parseLsRefs } from "./ls-refs.ts";
import { decodePackets, encodePackets } from "./pkt-line.ts";
import type { Packet } from "./pkt-line.ts";

/** @hime5 fu4-github-client.test.git-protocol.runs */
const RUNS = 200;

/** @hime5 fu4-github-client.test.git-protocol.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-github-client.test.git-protocol.last-packet */
const LAST_PACKET = 1;

/** @hime5 fu4-github-client.test.git-protocol.last-byte */
const LAST_BYTE = 1;

/** @hime5 fu4-github-client.test.git-protocol.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-github-client.test.git-protocol.start */
const START = 0;

/** @hime5 fu4-github-client.test.git-protocol.length-digits */
const LENGTH_DIGITS = 4;

/** @hime5 fu4-github-client.test.git-protocol.hexadecimal */
const HEXADECIMAL = 16;

/** @hime5 fu4-github-client.test.git-protocol.encoder */
const encoder = new TextEncoder();

/** @hime5 fu4-github-client.test.git-protocol.decoder */
const decoder = new TextDecoder();

/** @hime5 fu4-github-client.test.git-protocol.error-mark */
const ERROR_MARK = "ERR ";

type Outcome<Value> = { readonly read: Value } | { readonly error: string };

const lengthOf = (data: string): number => encoder.encode(data).length + LENGTH_DIGITS;

const lineOf = (data: string): string => {
  const digits = lengthOf(data).toString(HEXADECIMAL);
  return `${Str.padStart(LENGTH_DIGITS, "0")(digits)}${data}`;
};

const written = (packet: Packet): string => {
  if (packet.type === "data") {
    return lineOf(packet.data);
  }
  return { flush: "0000", delim: "0001" }[packet.type];
};

const streamOf = (packets: readonly Packet[]): string =>
  pipe(packets, Arr.map(written), Arr.join(""));

const isRefusal = (packet: Packet): boolean =>
  packet.type === "data" && Str.startsWith(ERROR_MARK)(packet.data);

const readingOf = (packets: readonly Packet[]): Outcome<readonly Packet[]> =>
  pipe(
    packets,
    Arr.findFirst(isRefusal),
    Option.match({
      onNone: () => ({ read: packets }),
      onSome: (refusal) => ({
        error: `in-band error: ${Str.slice(LENGTH_DIGITS + ERROR_MARK.length)(written(refusal))}`,
      }),
    }),
  );

const cutShort = (packets: readonly Packet[]): Outcome<readonly Packet[]> => {
  const whole = Arr.dropRight(packets, LAST_PACKET);
  const last = Arr.last(packets);
  if (pipe(whole, Arr.some(isRefusal)) || Option.isNone(last)) {
    return readingOf(whole);
  }
  if (last.value.type === "data") {
    const length = String(lengthOf(last.value.data));
    return { error: `packet line data is too short: expected ${length} bytes` };
  }
  return { error: "invalid packet line length: 000" };
};

const outcomeOf = <Value>(result: Result.Result<Value, string>): Outcome<Value> =>
  Result.match(result, {
    onFailure: (error): Outcome<Value> => ({ error }),
    onSuccess: (read): Outcome<Value> => ({ read }),
  });

/** @hime5 fu4-github-client.test.git-protocol.packet-arbitrary */
const packet = oneof(
  record({
    type: constant("data" as const),
    data: string({ minLength: 1, maxLength: 12, unit: "grapheme" }),
  }),
  record({
    type: constant("data" as const),
    data: constantFrom("peel\n", "é", "ERR", "ERR x"),
  }),
  record({ type: constantFrom("flush" as const, "delim" as const) }),
);

oracleProperty<readonly Packet[], readonly Observation[]>({
  id: "fu4-rules.git-protocol.packets",
  owns: [
    "src/repositories/git-protocol/pkt-line.ts#encodePackets",
    "src/repositories/git-protocol/pkt-line.ts#decodePackets",
  ],
  law: {
    statement:
      "A data packet is its length in bytes, counted with the four digits that hold it, followed by its data; 0000 is a flush and 0001 a delimiter. decodePackets reads back what encodePackets wrote, stops at an error that the server sends, and rejects a stream that loses its last byte.",
    authority: "https://git-scm.com/docs/gitprotocol-common#_pkt_line_format",
    limits: "Data of up to twelve characters.",
  },
  histories: {
    arbitrary: array(packet, { minLength: 1, maxLength: 6 }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (packets) => [
    { checkpoint: "encoded", value: streamOf(packets) },
    { checkpoint: "decoded", value: readingOf(packets) },
    { checkpoint: "cut", value: cutShort(packets) },
  ],
  driver: (packets, observe) => {
    const bytes = encodePackets(packets);
    observe("encoded", decoder.decode(bytes));
    const cut = bytes.subarray(START, -LAST_BYTE);
    observe("decoded", outcomeOf(decodePackets(bytes)));
    observe("cut", outcomeOf(decodePackets(cut)));
  },
  check: (_packets, observations, expected) =>
    differs("decoded", "packet lines", observations, expected) ?? pass,
});

/** @hime5 fu4-github-client.test.git-protocol.refused-lengths */
const REFUSED_LENGTHS: Readonly<Record<string, string>> = {
  zzzz: "invalid packet line length: zzzz",
  "0002": "invalid packet line: unexpected control code 2",
  "0003": "invalid packet line: unexpected control code 3",
  "0004": "invalid packet line: unexpected control code 4",
  "00": "invalid packet line length: 00",
};

oracleProperty<string, readonly Observation[]>({
  id: "fu4-rules.git-protocol.refused-lengths",
  owns: ["src/repositories/git-protocol/pkt-line.ts#decodePackets"],
  law: {
    statement:
      "A length that is not four hexadecimal digits, or that is neither a flush, a delimiter nor long enough to hold data, is an error that names it.",
    authority: "https://git-scm.com/docs/gitprotocol-common#_pkt_line_format",
    limits: "The response-end packet 0002, which only stateless connections send, is an error.",
  },
  histories: { enumerated: Rec.keys(REFUSED_LENGTHS) },
  model: (digits) => [{ checkpoint: "decoded", value: { error: REFUSED_LENGTHS[digits] } }],
  driver: (digits, observe) => {
    const bytes = encoder.encode(digits);
    observe("decoded", outcomeOf(decodePackets(bytes)));
  },
  check: (_digits, observations, expected) =>
    differs("decoded", "refused lengths", observations, expected) ?? pass,
});

/** @hime5 fu4-github-client.test.git-protocol.ref */
interface Ref {
  readonly name: string;
  readonly oid: string;
  readonly peeled: readonly string[];
}

/** @hime5 fu4-github-client.test.git-protocol.answer */
interface Answer {
  readonly refs: readonly Ref[];
  readonly ignored: readonly Ref[];
  readonly ending: string;
  readonly agent: string;
  readonly format: Parameters<typeof lsRefsRequest>[1];
}

const refLine =
  (ending: string) =>
  ({ name, oid, peeled }: Ref): string => {
    const attributes = pipe(
      peeled,
      Arr.map((found) => ` peeled:${found}`),
      Arr.join(""),
    );
    return lineOf(`${oid} ${name}${attributes}${ending}`);
  };

const answerOf = ({ refs, ignored, ending }: Answer): string => {
  const linesOf = (sent: readonly Ref[]): string =>
    pipe(sent, Arr.map(refLine(ending)), Arr.join(""));
  return `${linesOf(refs)}${written({ type: "flush" })}${linesOf(ignored)}`;
};

/** @hime5 fu4-github-client.test.git-protocol.format-lines */
const FORMAT_LINES = { sha1: "", sha256: lineOf("object-format=sha256\n") } as const;

const requestOf = ({ agent, format }: Answer): string =>
  Arr.join(
    [
      lineOf("command=ls-refs\n"),
      FORMAT_LINES[format],
      lineOf(`agent=${agent}\n`),
      written({ type: "delim" }),
      lineOf("peel\n"),
      lineOf("ref-prefix refs/heads/\n"),
      lineOf("ref-prefix refs/tags/\n"),
      written({ type: "flush" }),
    ],
    "",
  );

/** @hime5 fu4-github-client.test.git-protocol.digit-arbitrary */
const digit = constantFrom("0", "1", "7", "9", "a", "c", "f");

/** @hime5 fu4-github-client.test.git-protocol.oid-arbitrary */
const oid = oneof(
  string({ minLength: 40, maxLength: 40, unit: digit }),
  string({ minLength: 64, maxLength: 64, unit: digit }),
);

/** @hime5 fu4-github-client.test.git-protocol.ref-arbitrary */
const ref = record({
  name: constantFrom("HEAD", "refs/heads/main", "refs/tags/v1", "refs/tags/日本"),
  oid,
  peeled: array(oid, { maxLength: 1 }),
});

/** @hime5 fu4-github-client.test.git-protocol.refs-arbitrary */
const refs = array(ref, { maxLength: 4 });

oracleProperty<Answer, readonly Observation[]>({
  id: "fu4-rules.git-protocol.ls-refs",
  owns: [
    "src/repositories/git-protocol/ls-refs.ts#lsRefsRequest",
    "src/repositories/git-protocol/ls-refs.ts#parseLsRefs",
  ],
  law: {
    statement:
      "The request asks for the heads and the tags with their peeled objects, and names the object format when it is not SHA-1, which a server assumes. The answer gives every ref up to the flush, with the object that a tag peels to when there is one.",
    authority: "https://git-scm.com/docs/protocol-v2#_ls_refs",
    limits: "Objects named by SHA-1 or SHA-256, without a check that one answer uses one of them.",
  },
  histories: {
    arbitrary: record({
      refs,
      ignored: refs,
      ending: constantFrom("", "\n"),
      agent: constantFrom("agent", "fu4/1.0"),
      format: constantFrom("sha1" as const, "sha256" as const),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (answer) => {
    const read = pipe(
      answer.refs,
      Arr.map((sent) => ({
        name: sent.name,
        oid: Option.getOrElse(Arr.head(sent.peeled), () => sent.oid),
      })),
    );
    return [
      { checkpoint: "request", value: requestOf(answer) },
      { checkpoint: "answer", value: { read } },
    ];
  },
  driver: (answer, observe) => {
    const bytes = encoder.encode(answerOf(answer));
    observe("request", decoder.decode(lsRefsRequest(answer.agent, answer.format)));
    observe("answer", outcomeOf(parseLsRefs(bytes)));
  },
  check: (_answer, observations, expected) =>
    differs("answer", "refs", observations, expected) ?? pass,
});

/** @hime5 fu4-github-client.test.git-protocol.malformed */
interface Malformed {
  readonly line: string;
  readonly ending: string;
}

oracleProperty<Malformed, readonly Observation[]>({
  id: "fu4-rules.git-protocol.malformed-refs",
  owns: ["src/repositories/git-protocol/ls-refs.ts#parseLsRefs"],
  law: {
    statement:
      "A line that is not an object name, a space and a ref name is an error that shows it without its line ending.",
    authority: "https://git-scm.com/docs/protocol-v2#_ls_refs",
    limits: "Lines without an object name of forty or sixty-four digits.",
  },
  histories: {
    arbitrary: record({
      line: constantFrom("nope", "HEAD", "ac7cfa9 HEAD", " refs/heads/main"),
      ending: constantFrom("", "\n"),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: ({ line }) => [{ checkpoint: "answer", value: { error: `malformed line ref: ${line}` } }],
  driver: ({ line, ending }, observe) => {
    const bytes = encoder.encode(lineOf(`${line}${ending}`));
    observe("answer", outcomeOf(parseLsRefs(bytes)));
  },
  check: (_malformed, observations, expected) =>
    differs("answer", "malformed ref", observations, expected) ?? pass,
});
