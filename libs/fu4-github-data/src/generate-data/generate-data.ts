import { Array as Arr, Effect, FileSystem, Path, Record as Rec, Schema, pipe } from "effect";

import { shared } from "./shared.ts";
import { zizmorData } from "./zizmor.ts";

/** @hime5 fu4-github-data.generate-data.indent */
const INDENT = 2;

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown, { space: INDENT }));

/** @internal */
export const generateData = Effect.fn(function* generateData(output: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const data = yield* Effect.all({ ...shared, zizmor: zizmorData }, { concurrency: "unbounded" });
  const { zizmor, ...files } = data;
  yield* pipe(
    [...Rec.toEntries(files), ...Rec.toEntries(zizmor)],
    Arr.map(([name, value]) =>
      Effect.gen(function* write() {
        const file = path.join(output, name);
        const json = yield* encodeJson(value);
        yield* fileSystem.makeDirectory(path.dirname(file), { recursive: true });
        yield* fileSystem.writeFileString(file, `${json}\n`);
      }),
    ),
    Effect.all,
  );
});
