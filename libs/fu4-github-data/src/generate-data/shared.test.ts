import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  Array as Arr,
  Effect,
  FileSystem,
  ManagedRuntime,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { shared } from "./shared.ts";

/** @hime5 fu4-github-data.test.shared.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("the command writes the files that the rules read", () =>
  Effect.gen(function* written() {
    const fileSystem = yield* FileSystem.FileSystem;
    const read = yield* fileSystem.readDirectory(new URL("../github", import.meta.url).pathname);

    expect(Arr.sortBy(Str.Order)(Rec.keys(shared))).toStrictEqual(
      pipe(
        read,
        Arr.map((name) => `github/${name}`),
        Arr.sortBy(Str.Order),
      ),
    );
  }).pipe(services.runPromise));
