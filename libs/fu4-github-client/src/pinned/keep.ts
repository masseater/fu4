import { localDirectory } from "@r_masseater/node-repo/local-state";
import { Effect, FileSystem, Path } from "effect";

/** @hime5 fu4-github-client.pinned.owner */
const OWNER = "fu4";

/** @hime5 fu4-github-client.pinned.file */
const FILE = "definition.yml";

/** @internal */
export const kept = Effect.fn(function* kept<Failure, Requirements>(
  name: string,
  ask: Effect.Effect<string, Failure, Requirements>,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* localDirectory({
    owner: OWNER,
    name,
    fill: (into) =>
      ask.pipe(Effect.flatMap((text) => fileSystem.writeFileString(path.join(into, FILE), text))),
  });
  return yield* fileSystem.readFileString(path.join(directory, FILE));
});
