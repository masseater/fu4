import { groupOf, groupsOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Order, pipe } from "effect";

import type { Comment } from "#/findings/index.ts";

/** @hime5 fu4-zizmor-audits.uses.version-comment-pattern */
const VERSION_COMMENT = /^#\s*(?:(?:tag|version|ver)\s*[:=]\s*)?(?<version>\S+)$/u;

/** @hime5 fu4-zizmor-audits.uses.ratchet-comment-pattern */
const RATCHET_COMMENT = /^#\s*ratchet:[^@]+@(?<version>\S+)$/u;

/** @hime5 fu4-zizmor-audits.uses.version-pattern */
const VERSION = /^v?(?<major>\d+)(?:\.(?<minor>\d+))?(?:\.(?<patch>\d+))?$/u;

/** @hime5 fu4-zizmor-audits.uses.missing-part */
const MISSING = 0;

/** @hime5 fu4-zizmor-audits.uses.version-parts */
export const VERSION_PARTS = ["major", "minor", "patch"] as const;

type VersionPart = (typeof VERSION_PARTS)[number];

/** @hime5 fu4-zizmor-audits.uses.version.version */
export type Version = Readonly<Record<VersionPart, number>>;

const versionIn = (pattern: RegExp, text: string): Option.Option<string> =>
  groupOf("version")(pattern.exec(text));

export const ratchetVersionOf = (raw: string): Option.Option<string> =>
  versionIn(RATCHET_COMMENT, raw);

export const commentVersionOf = (raw: string): Option.Option<string> =>
  versionIn(VERSION_COMMENT, raw);

export const rawVersionOf = (comment: Comment): Option.Option<string> =>
  Option.orElse(ratchetVersionOf(comment.raw), () => commentVersionOf(comment.raw));

const numberOf = (text: string | undefined): number =>
  Option.match(Option.fromNullishOr(text), { onNone: () => MISSING, onSome: Number });

export const parseVersion = (raw: string): Option.Option<Version> =>
  pipe(
    groupsOf(VERSION)(raw),
    Option.map(({ major, minor, patch }) => ({
      major: numberOf(major),
      minor: numberOf(minor),
      patch: numberOf(patch),
    })),
  );

export const versionOfComment = (comment: Comment): Option.Option<Version> =>
  pipe(rawVersionOf(comment), Option.flatMap(parseVersion));

const versionOrder: Order.Order<Version> = pipe(
  VERSION_PARTS,
  Arr.map((part) => Order.mapInput(Order.Number, (version: Version) => version[part])),
  Order.combineAll,
);

export const isBefore =
  (limit: Version) =>
  (version: Version): boolean =>
    Order.isLessThan(versionOrder)(version, limit);
