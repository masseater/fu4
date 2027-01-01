import { Array as Arr, Effect, FileSystem, Path, Record as Rec, Schema, pipe } from "effect";

import { shared } from "./shared.ts";
import { zizmorData } from "./zizmor.ts";

export type { PopularInput } from "./popular.ts";

/** @hime5 fu4-github-data.generate-data.indent */
const INDENT = 2;

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown, { space: INDENT }));

/** @internal */
export const generateData = Effect.fn(function* generateData(output: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const data = yield* Effect.all({ ...shared, zizmor: zizmorData }, { concurrency: "unbounded" });
  const { zizmor, ...files } = data;
  yield* fileSystem.makeDirectory(path.join(output, "zizmor"), { recursive: true });
  yield* pipe(
    [...Rec.toEntries(files), ...Rec.toEntries(zizmor)],
    Arr.map(([name, value]) =>
      encodeJson(value).pipe(
        Effect.flatMap((json) => fileSystem.writeFileString(path.join(output, name), `${json}\n`)),
      ),
    ),
    Effect.all,
  );
});
