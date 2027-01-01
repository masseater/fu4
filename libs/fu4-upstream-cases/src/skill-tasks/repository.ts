import { Config, Effect, FileSystem, Option, Path, Record as Rec } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

/** @hime5 fu4-upstream-cases.skill-tasks.solution-under-test */
const SOLUTION_UNDER_TEST = Config.option(Config.String("FU4_TASK_DIR"));

/** @hime5 fu4-upstream-cases.skill-tasks.linked-packages */
const LINKED = ["@r_masseater/fu4", "@r_masseater/vpa", "vite-plus", "effect"];

/** @hime5 fu4-upstream-cases.skill-tasks.task */
interface Task {
  readonly rules: string;
  readonly start: string;
}

const linkPackages = Effect.fn(function* linkPackages(root: string, rules: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const link = Effect.fn(function* link(name: string, target: string) {
    const place = path.join(root, "node_modules", name);
    yield* fileSystem.makeDirectory(path.dirname(place), { recursive: true });
    yield* fileSystem.symlink(target, place);
  });
  yield* link("@r_masseater/fu4-rules", rules);
  for (const name of LINKED) {
    yield* link(name, path.join(rules, "node_modules", name));
  }
});

/** @internal */
export const taskRepository = Effect.fn(function* taskRepository(
  { rules, start }: Task,
  files: Readonly<Record<string, string>>,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* fileSystem.makeTempDirectoryScoped({ prefix: "fu4-skill-task-" });
  yield* fileSystem.copy(start, root);
  for (const [name, text] of Rec.toEntries(files)) {
    yield* fileSystem.writeFileString(path.join(root, name), text);
  }
  yield* linkPackages(root, rules);
  yield* spawner.exitCode(ChildProcess.make("git", ["init", "-q"], { cwd: root }));
  return root;
});

/** @internal */
export const solutionOr = Effect.fn(function* solutionOr<Failure, Requirements>(
  expected: Effect.Effect<string, Failure, Requirements>,
) {
  const given = yield* SOLUTION_UNDER_TEST;
  return yield* Option.match(given, { onNone: () => expected, onSome: Effect.succeed });
});
