import { layer as nodeFileSystem } from "@effect/platform-node-shared/NodeFileSystem";
import { layer as nodePath } from "@effect/platform-node-shared/NodePath";
import { Effect, Layer, ManagedRuntime } from "effect";
import type { FileSystem, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import type { HttpClient } from "effect/http";

/** @hime5 fu4-rules.github-services.runtime */
const runtime = ManagedRuntime.make(
  Layer.mergeAll(FetchHttpClient.layer, nodeFileSystem, nodePath),
);

/** @hime5 fu4-rules.github-services.services */
type GitHubServices = FileSystem.FileSystem | HttpClient.HttpClient | Path.Path;

/** @internal */
export const withServices = <Value, Failure>(
  effect: Effect.Effect<Value, Failure, GitHubServices>,
): Effect.Effect<Value, Failure> =>
  runtime.contextEffect.pipe(Effect.flatMap((context) => Effect.provideContext(effect, context)));
