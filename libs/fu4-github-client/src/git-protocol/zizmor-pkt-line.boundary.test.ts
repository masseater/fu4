import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { Array as Arr, Effect, ManagedRuntime, Option, Result, Schema, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { decodePackets, encodePackets } from "./pkt-line.ts";

/** @hime5 fu4-github-client.test.zizmor-pkt-line.error */
const ERROR = "error";

/** @hime5 fu4-github-client.test.zizmor-pkt-line.packet-schema */
const PacketSchema = Schema.Union([
  Schema.Struct({ type: Schema.Literal("data"), data: Schema.String }),
  Schema.Struct({ type: Schema.Literals(["flush", "delim"]) }),
]);

/** @hime5 fu4-github-client.test.zizmor-pkt-line.decoded */
const Decoded = Schema.Union([
  Schema.Struct({ packet: PacketSchema }),
  Schema.Struct({ error: Schema.String }),
]);

/** @hime5 fu4-github-client.test.zizmor-pkt-line.encode-case */
const EncodeCase = Schema.Struct({ id: Schema.String, packet: PacketSchema, bytes: Schema.String });

/** @hime5 fu4-github-client.test.zizmor-pkt-line.decode-case */
const DecodeCase = Schema.Struct({
  id: Schema.String,
  bytes: Schema.Array(Schema.Int),
  result: Decoded,
});

/** @hime5 fu4-github-client.test.zizmor-pkt-line.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    pktEncode: Schema.Array(EncodeCase),
    pktDecode: Schema.Array(DecodeCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

/** @hime5 fu4-github-client.test.zizmor-pkt-line.text-decoder */
const textDecoder = new TextDecoder();

const encoded = (found: Units["pktEncode"][number]): Outcome => ({
  id: found.id,
  want: found.bytes,
  have: textDecoder.decode(encodePackets([found.packet])),
});

const wantDecoded = (found: Units["pktDecode"][number]): unknown => {
  if ("packet" in found.result) {
    return found.result.packet;
  }
  return ERROR;
};

const firstLine = ({ bytes, result }: Units["pktDecode"][number]): readonly number[] => {
  if ("packet" in result) {
    return Arr.take(bytes, encodePackets([result.packet]).length);
  }
  return bytes;
};

const firstPacket = (bytes: readonly number[]): unknown =>
  pipe(
    decodePackets(Uint8Array.from(bytes)),
    Result.getSuccess,
    Option.flatMap(Arr.head),
    Option.getOrElse(() => ERROR),
  );

const decoded = (found: Units["pktDecode"][number]): Outcome => ({
  id: found.id,
  want: wantDecoded(found),
  have: firstPacket(firstLine(found)),
});

/** @hime5 fu4-github-client.test.zizmor-pkt-line.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for pkt-lines", () =>
  Effect.gen(function* matchesZizmorPktLine() {
    const units = yield* recorded;
    const outcomes = [
      ...pipe(units.pktEncode, Arr.map(encoded)),
      ...pipe(units.pktDecode, Arr.map(decoded)),
    ];

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));
