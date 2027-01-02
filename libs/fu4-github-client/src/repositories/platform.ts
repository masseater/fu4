import { Effect, FileSystem, Path } from "effect";
import type { Redacted } from "effect";

import { transport, withServices } from "#/github/index.ts";
import type { GitHubClient } from "#/lookups/index.ts";

import { makeClient } from "./client.ts";
import { REACHABLE_FILE, reachabilityOf } from "./reachability.ts";
import type { Reachability } from "./reachability.ts";

const savedReachability = Effect.fn(function* savedReachability(root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, REACHABLE_FILE);
  const append = (line: string): Effect.Effect<void> =>
    fileSystem
      .makeDirectory(path.dirname(file), { recursive: true })
      .pipe(
        Effect.andThen(fileSystem.writeFileString(file, line, { flag: "a" })),
        Effect.ignore({ log: "Warn" }),
      );
  const saved = yield* fileSystem.readFileString(file).pipe(
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed("")),
    Effect.tapError((error) => Effect.logWarning(error)),
    Effect.orElseSucceed(() => ""),
  );
  const reachability: Reachability = reachabilityOf(append)(saved);
  return reachability;
});

const started = Effect.fn(function* started(root: string, token: Redacted.Redacted) {
  const reachability = yield* savedReachability(root);
  return yield* makeClient({ token, transport: yield* transport }, reachability);
});

export const startClient =
  (root: string) =>
  (token: Redacted.Redacted): Effect.Effect<GitHubClient> =>
    withServices(started(root, token));
