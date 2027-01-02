import { splitOnce } from "@r_masseater/fu4-rule-kit/text";
import { DOCKER_PREFIX } from "@r_masseater/fu4-rule-kit/uses";
import { Array as Arr, Option, Predicate, Result, String as Str, pipe } from "effect";

/** @hime5 fu4-zizmor-documents.uses.repository-uses */
export interface RepositoryUses {
  readonly type: "repository";
  readonly raw: string;
  readonly owner: string;
  readonly repo: string;
  readonly slug: string;
  readonly subpath: Option.Option<string>;
  readonly gitRef: string;
}

/** @hime5 fu4-zizmor-documents.uses.docker-uses */
export interface DockerUses {
  readonly type: "docker";
  readonly raw: string;
  readonly image: string;
  readonly tag: Option.Option<string>;
  readonly hash: Option.Option<string>;
}

/** @hime5 fu4-zizmor-documents.uses.local-uses */
export interface LocalUses {
  readonly type: "local";
  readonly raw: string;
}

/** @hime5 fu4-zizmor-documents.uses.uses */
export type Uses = RepositoryUses | DockerUses | LocalUses;

/** @hime5 fu4-zizmor-documents.uses.slug-parts */
const SLUG_PARTS = 3;

/** @hime5 fu4-zizmor-documents.uses.owner-repo */
const OWNER_REPO = 2;

/** @hime5 fu4-zizmor-documents.uses.separator-width */
const SEPARATOR_WIDTH = 1;

/** @hime5 fu4-zizmor-documents.uses.start */
const START = 0;

const isRegistry = (registry: string): boolean =>
  registry === "localhost" || Str.includes(".")(registry) || Str.includes(":")(registry);

const imageParts = (image: string): Pick<DockerUses, "image" | "tag" | "hash"> => {
  const pinned = splitOnce(image, "@");
  if (Option.isSome(pinned)) {
    const [name, hash] = pinned.value;
    return { image: name, tag: Option.none(), hash: Option.some(hash) };
  }
  return Option.match(splitOnce(image, ":"), {
    onNone: () => ({ image, tag: Option.none(), hash: Option.none() }),
    onSome: ([name, tag]) => ({
      image: name,
      tag: Option.liftPredicate(tag, Str.isNonEmpty),
      hash: Option.none(),
    }),
  });
};

export const parseDocker = (raw: string): DockerUses => {
  const trimmed = Str.trim(raw);
  const registry = pipe(
    splitOnce(trimmed, "/"),
    Option.filter(([head]) => isRegistry(head)),
  );
  const image = Option.match(registry, { onNone: () => trimmed, onSome: ([, rest]) => rest });
  return { type: "docker", raw, ...imageParts(image) };
};

const subpathOf = (components: readonly string[]): Option.Option<string> =>
  pipe(
    Option.liftPredicate(components, (each) => each.length >= SLUG_PARTS),
    Option.map((each) => pipe(Arr.drop(each, OWNER_REPO), Arr.join("/"))),
  );

const repositoryOf =
  (raw: string, uses: string) =>
  ([path, gitRef]: readonly [string, string]): Result.Result<RepositoryUses, string> => {
    const components = Str.split("/")(path);
    const [owner, repo] = components;
    if (!Predicate.isString(owner) || !Predicate.isString(repo)) {
      return Result.fail(`malformed \`uses\` ref: owner/repo slug is too short: ${uses}`);
    }
    const subpath = subpathOf(components);
    return Result.succeed({
      type: "repository",
      raw,
      owner,
      repo,
      slug: Option.match(subpath, { onNone: () => path, onSome: () => `${owner}/${repo}` }),
      subpath,
      gitRef,
    });
  };

const parseRepository = (raw: string): Result.Result<RepositoryUses, string> => {
  const uses = Str.trim(raw);
  return pipe(
    uses,
    Str.lastIndexOf("@"),
    Option.map(
      (at) => [Str.slice(START, at)(uses), Str.slice(at + SEPARATOR_WIDTH)(uses)] as const,
    ),
    Result.fromOption(() => `malformed \`uses\` ref: missing \`@<ref>\` in ${uses}`),
    Result.flatMap(repositoryOf(raw, uses)),
  );
};

export const parseUses = (raw: string): Result.Result<Uses, string> => {
  const uses = Str.trim(raw);
  if (Str.startsWith("./")(uses) || Str.startsWith("$/")(uses)) {
    return Result.succeed({ type: "local", raw: uses });
  }
  if (Str.startsWith(DOCKER_PREFIX)(uses)) {
    return Result.succeed(parseDocker(Str.slice(DOCKER_PREFIX.length)(uses)));
  }
  return parseRepository(uses);
};
