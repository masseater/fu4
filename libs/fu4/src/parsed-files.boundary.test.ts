import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Order,
  Path,
  Predicate,
  String as Str,
  Tracer,
  pipe,
} from "effect";
import { expect, test } from "vite-plus/test";

import { parsedFiles } from "./parsed-files.ts";

/** @hime5 fu4.test.parsed-files.recording */
interface Recording {
  readonly spans: readonly Tracer.NativeSpan[];
  readonly tracer: Tracer.Tracer;
}

const recording = (): Recording => {
  const spans: Tracer.NativeSpan[] = [];
  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options);
      spans.push(span);
      return span;
    },
  });
  return { spans, tracer };
};

const isOurs = ({ name }: Tracer.NativeSpan): boolean => Str.startsWith("fu4.")(name);

const tookTime = ({ status }: Tracer.NativeSpan): boolean =>
  Predicate.isTagged(status, "Ended") && status.endTime > status.startTime;

const parentOf = (spans: readonly Tracer.NativeSpan[], { parent }: Tracer.NativeSpan): string =>
  pipe(
    parent,
    Option.flatMap(({ spanId }) => Arr.findFirst(spans, (found) => found.spanId === spanId)),
    Option.match({ onNone: () => "none", onSome: ({ name }) => name }),
  );

test("records how long each file took inside the span of the native call", () =>
  Effect.gen(function* records() {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fileSystem.makeTempDirectoryScoped();
    yield* fileSystem.writeFileString(path.join(root, "a.yml"), "on: push\n");
    yield* fileSystem.writeFileString(path.join(root, "b.yml"), "on: push\n");
    const { spans, tracer } = recording();

    yield* parsedFiles(root, ["a.yml", "missing.yml", "b.yml"]).pipe(Effect.withTracer(tracer));
    const found = pipe(
      spans,
      Arr.filter(isOurs),
      Arr.map((span) => ({
        name: span.name,
        file: String(span.attributes.get("code.file.path")),
        parent: parentOf(spans, span),
        tookTime: tookTime(span),
      })),
      Arr.sortWith(({ name, file }) => `${name} ${file}`, Order.String),
    );

    expect(found).toStrictEqual([
      { name: "fu4.native", file: "undefined", parent: "none", tookTime: true },
      { name: "fu4.parse_file", file: "a.yml", parent: "fu4.native", tookTime: true },
      { name: "fu4.parse_file", file: "b.yml", parent: "fu4.native", tookTime: true },
      { name: "fu4.parse_file", file: "missing.yml", parent: "fu4.native", tookTime: true },
    ]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
