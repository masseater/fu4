import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Array as Arr, Effect, Exit, FileSystem, Path, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { native } from "./native.ts";

/** @hime5 fu4.test.native.directory */
const directory = Effect.gen(function* directory() {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectoryScoped();
  yield* fileSystem.makeDirectory(path.join(root, "folder"));
  yield* fileSystem.writeFileString(path.join(root, "a.yml"), "on: push\n");
  yield* fileSystem.writeFile(path.join(root, "bad.yml"), Buffer.from("613aff", "hex"));
  yield* fileSystem.symlink("a.yml", path.join(root, "link.yml"));
  yield* fileSystem.symlink("nowhere", path.join(root, "broken.yml"));
  return root;
});

test("finds what a link leads to instead of the link", () =>
  Effect.gen(function* finds() {
    const root = yield* directory;
    const addon = yield* native;
    const found = pipe(
      ["a.yml", "link.yml", "folder", "broken.yml", "none.yml", "a.yml/below"],
      Arr.filter((path) => addon.pathExists(root, path)),
    );

    expect(found).toStrictEqual(["a.yml", "link.yml", "folder"]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("reads a text only where the file holds one", () =>
  Effect.gen(function* reads() {
    const root = yield* directory;
    const addon = yield* native;
    const texts = pipe(
      ["link.yml", "bad.yml", "folder", "broken.yml"],
      Arr.map((path) => addon.readText(root, path) ?? "none"),
    );

    expect(texts).toStrictEqual(["on: push\n", "none", "none", "none"]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("leaves out a missing file, keeps one that is not UTF-8 and names one it cannot read", () =>
  Effect.gen(function* parses() {
    const root = yield* directory;
    const addon = yield* native;
    const parsed = pipe(
      addon.parsePaths(root, ["none.yml", "bad.yml", "a.yml"]),
      Arr.map(({ path, source }) => [path, source instanceof Uint8Array]),
    );
    const refused = yield* Effect.try({
      try: () => addon.parsePaths(root, ["a.yml", "folder"]),
      catch: String,
    }).pipe(Effect.exit);

    expect(parsed).toStrictEqual([
      ["bad.yml", false],
      ["a.yml", true],
    ]);
    expect(refused).toStrictEqual(Exit.fail("Error: folder: Is a directory (os error 21)"));
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
