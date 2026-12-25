import { Config, Redacted } from "effect";

/** @hime5 fu4-rules.github-token.token */
export const githubToken: Config.Config<Redacted.Redacted> = Config.NonEmptyString(
  "ZIZMOR_GITHUB_TOKEN",
).pipe(
  Config.orElse(() => Config.NonEmptyString("GH_TOKEN")),
  Config.orElse(() => Config.NonEmptyString("GITHUB_TOKEN")),
  Config.map((token) => Redacted.make(token)),
);
