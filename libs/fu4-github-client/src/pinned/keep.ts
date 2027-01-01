import { localDirectory } from "@r_masseater/node-repo/local-state";
import { Effect, FileSystem, Path, Semaphore } from "effect";

/** @hime5 fu4-github-client.pinned.owner */
const OWNER = "fu4";

/** @hime5 fu4-github-client.pinned.file */
const FILE = "definition.yml";

/** @hime5 fu4-github-client.pinned.one */
const ONE = 1;

/** @hime5 fu4-github-client.pinned.turns */
const turns = new Map<string, Semaphore.Semaphore>();

const turnOf = (name: string): Semaphore.Semaphore =>
  turns.getOrInsertComputed(name, () => Semaphore.makeUnsafe(ONE));

const readOrFill = Effect.fn(function* readOrFill<Failure, Requirements>(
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

/** @internal */
export const kept = <Failure, Requirements>(
  name: string,
  ask: Effect.Effect<string, Failure, Requirements>,
): ReturnType<typeof readOrFill<Failure, Requirements>> =>
  turnOf(name).withPermit(readOrFill(name, ask));
