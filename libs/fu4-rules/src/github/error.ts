import { Schema } from "effect";
import type { Effect } from "effect";

const taggedError = Schema.TaggedError;

export class GitHubError extends taggedError<GitHubError, { readonly brand: unique symbol }>()(
  "GitHubError",
  { message: Schema.String },
) {}

export type GitHubEffect<Value> = Effect.Effect<Value, GitHubError>;
