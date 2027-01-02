import { fu4 } from "@r_masseater/fu4";
import { NODE_MODULES_DIRECTORY } from "@r_masseater/glossary";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
import { Config, Effect, FileSystem, Option, Path } from "effect";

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
    const place = path.join(root, NODE_MODULES_DIRECTORY, name);
    yield* fileSystem.makeDirectory(path.dirname(place), { recursive: true });
    yield* fileSystem.symlink(target, place);
  });
  yield* link("@r_masseater/fu4-rules", rules);
  for (const name of LINKED) {
    yield* link(name, path.join(rules, NODE_MODULES_DIRECTORY, name));
  }
});

/** @internal */
export const taskRepository = Effect.fn(function* taskRepository(
  { rules, start }: Task,
  files: Readonly<Record<string, string>>,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const { root } = yield* testRepository(fu4(), files);
  yield* fileSystem.copy(start, root);
  yield* linkPackages(root, rules);
  return root;
});

/** @internal */
export const solutionOr = Effect.fn(function* solutionOr<Failure, Requirements>(
  expected: Effect.Effect<string, Failure, Requirements>,
) {
  const given = yield* SOLUTION_UNDER_TEST;
  return yield* Option.match(given, { onNone: () => expected, onSome: Effect.succeed });
});
