import { splitOnce } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { anyScalar, mistake, required, sequence, string, struct } from "#/decoding/index.ts";
import type { Decoder } from "#/decoding/index.ts";

import type {
  PreCommitConfigModel,
  PreCommitHooksModel,
  RemoteTarget,
  RemoteUrl,
  RepoModel,
} from "./model.ts";

/** @hime5 fu4-zizmor-documents.pre-commit.special-repos */
const SPECIAL = new Set(["local", "meta", "builtin"]);

const nonEmpty =
  <Value>(item: Decoder<Value>): Decoder<readonly Value[]> =>
  (node) =>
    Result.flatMap(sequence(item)(node), (items) =>
      Result.liftPredicate(
        items,
        (each) => Arr.isReadonlyArrayNonEmpty(each),
        () => mistake(node)("expected at least one item, but found none"),
      ),
    );

const hook = struct((fields) => required("id")(string)(fields));

const parseUrl = (text: string): Result.Result<RemoteUrl, string> =>
  Result.try({
    try: (): RemoteUrl => {
      const { href, protocol, hostname, pathname } = new URL(text);
      return { href, protocol, hostname, pathname };
    },
    catch: () => `invalid URL: ${text}`,
  });

const invalidScp = (raw: string): string => `invalid SCP Git target: ${raw}`;

const scpRest = (raw: string): Result.Result<string, string> =>
  Option.match(splitOnce(raw, "@"), {
    onNone: () => Result.succeed(raw),
    onSome: ([user, rest]) =>
      Result.liftPredicate(
        rest,
        () => Str.isNonEmpty(user),
        () => invalidScp(raw),
      ),
  });

const scpOf = (raw: string): Result.Result<RemoteTarget, string> =>
  Result.flatMap(scpRest(raw), (rest) =>
    pipe(
      splitOnce(rest, ":"),
      Option.filter(([host, path]) => Str.isNonEmpty(host) && Str.isNonEmpty(path)),
      Option.map(([host, path]): RemoteTarget => ({ type: "scp", raw, host, path })),
      Result.fromOption(() => invalidScp(raw)),
    ),
  );

const targetOf = (text: string): Result.Result<RemoteTarget, string> =>
  Result.match(parseUrl(text), {
    onSuccess: (url) => Result.succeed<RemoteTarget>({ type: "url", url }),
    onFailure: () =>
      Result.orElse(scpOf(text), () =>
        Result.map(parseUrl(`file://${text}`), (url): RemoteTarget => ({
          type: "path",
          path: text,
          url,
        })),
      ),
  });

const remoteTarget: Decoder<RemoteTarget> = (node) =>
  Result.flatMap(string(node), (text) => Result.mapError(targetOf(text), mistake(node)));

const repo: Decoder<RepoModel> = struct((fields) =>
  Result.gen(function* decode() {
    const name = yield* required("repo")(string)(fields);
    if (SPECIAL.has(name)) {
      return { type: "special", repo: name };
    }
    const target = yield* required("repo")(remoteTarget)(fields);
    const rev = yield* required("rev")(string)(fields);
    yield* required("hooks")(nonEmpty(hook))(fields);
    return { type: "remote", repo: name, target, rev };
  }),
);

export const decodePreCommitConfig: Decoder<PreCommitConfigModel> = struct((fields) =>
  Result.map(required("repos")(nonEmpty(repo))(fields), (repos) => ({ repos })),
);

const hookDefinition = struct((fields) =>
  Result.gen(function* decode() {
    const id = yield* required("id")(anyScalar)(fields);
    yield* required("name")(anyScalar)(fields);
    yield* required("entry")(anyScalar)(fields);
    yield* required("language")(anyScalar)(fields);
    return id;
  }),
);

export const decodePreCommitHooks: Decoder<PreCommitHooksModel> = (node) =>
  Result.map(nonEmpty(hookDefinition)(node), (hooks) => ({ hooks }));
