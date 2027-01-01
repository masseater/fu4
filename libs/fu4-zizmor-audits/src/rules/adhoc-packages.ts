import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import type { Audit, AuditContext, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  hidden,
  primary,
  severity,
  withKeys,
  withinAt,
} from "#/findings/index.ts";
import { NODE_PACKAGE_MANAGER } from "#/package-managers/index.ts";
import {
  is,
  isOperand,
  matchingCommands,
  next,
  reaches,
  stepCommands,
  take,
} from "#/scripts/index.ts";
import type { Taken } from "#/scripts/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.meta */
const meta = { ident: "adhoc-packages", desc: "ad-hoc installation of packages" } as const;

/** @hime5 fu4-zizmor-audits.rules.installer */
type Installer = (args: readonly string[]) => boolean;

/** @hime5 fu4-zizmor-audits.rules.value-options */
const VALUE_OPTIONS: ReadonlyMap<string, ReadonlySet<string>> = new Map<
  string,
  ReadonlySet<string>
>([
  [NODE_PACKAGE_MANAGER.pnpm, new Set(["-C", "--dir", "-F", "--filter", "--filter-prod"])],
  [NODE_PACKAGE_MANAGER.yarn, new Set(["--cwd", "--mutex", "--cache-folder"])],
]);

/** @hime5 fu4-zizmor-audits.rules.wrappers */
const WRAPPERS: ReadonlyMap<string, ReadonlySet<string>> = new Map<string, ReadonlySet<string>>([
  [NODE_PACKAGE_MANAGER.yarn, new Set(["global"])],
  [NODE_PACKAGE_MANAGER.pnpm, new Set(["recursive", "multi", "m"])],
]);

/** @hime5 fu4-zizmor-audits.rules.npm-installs */
const NPM_INSTALLS = new Set([
  "install",
  "i",
  "in",
  "ins",
  "inst",
  "insta",
  "instal",
  "isnt",
  "isnta",
  "isntal",
  "isntall",
  "add",
]);

const listed =
  (table: ReadonlyMap<string, ReadonlySet<string>>, name: string) =>
  (value: string): boolean =>
    Option.exists(Option.fromNullishOr(table.get(name)), (values) => values.has(value));

const skipsValue = (name: string, option: string): boolean =>
  !Str.includes("=")(option) && listed(VALUE_OPTIONS, name)(option);

const subcommand =
  (name: string) =>
  (args: readonly string[]): Option.Option<Taken> =>
    Option.flatMap(next(args), ({ value, rest }) => {
      if (value === "--") {
        return next(rest);
      }
      if (isOperand(value)) {
        return Option.some({ value, rest });
      }
      if (!skipsValue(name, value)) {
        return subcommand(name)(rest);
      }
      return Option.flatMap(next(rest), (skipped) => subcommand(name)(skipped.rest));
    });

const scopedSubcommand =
  (name: string) =>
  (args: readonly string[]): Option.Option<Taken> =>
    Option.flatMap(subcommand(name)(args), (first) => {
      if (name === NODE_PACKAGE_MANAGER.yarn && first.value === "workspace") {
        return Option.flatMap(next(first.rest), (scope) => subcommand(name)(scope.rest));
      }
      if (listed(WRAPPERS, name)(first.value)) {
        return subcommand(name)(first.rest);
      }
      return Option.some(first);
    });

const addsPackage =
  (name: string): Installer =>
  (args) =>
    Option.exists(
      scopedSubcommand(name)(args),
      ({ value, rest }) => value === "add" && pipe(rest, Arr.some(isOperand)),
    );

const npm: Installer = (args) =>
  Option.exists(
    take(isOperand)(args),
    ({ value, rest }) => NPM_INSTALLS.has(value) && pipe(rest, Arr.some(isOperand)),
  );

/** @hime5 fu4-zizmor-audits.rules.installers */
const INSTALLERS: Readonly<Record<string, Installer>> = {
  gem: reaches(is("install", "i"), isOperand),
  bundle: reaches(is("add"), isOperand),
  npm,
  yarn: addsPackage(NODE_PACKAGE_MANAGER.yarn),
  pnpm: addsPackage(NODE_PACKAGE_MANAGER.pnpm),
};

export const isAdhocInstall =
  (name: string) =>
  (args: readonly string[]): boolean =>
    Option.exists(Rec.get(INSTALLERS, name), (installer) => installer(args));

export const installCommands = matchingCommands((command) =>
  isAdhocInstall(command.name)(command.args),
);

const check = (step: StepView, context: AuditContext): Drafts =>
  pipe(
    stepCommands(installCommands)(context.parseScript)(step),
    Arr.map((command) =>
      pipe(
        finding(meta),
        severity(SEVERITY.low),
        confidence(SEVERITY.high),
        at(hidden(step.location)),
        at(step.locationWithGrip),
        atPath(
          step.location,
          primary,
          withKeys("run"),
          withinAt(command.start)(command.text),
          annotated("installs a package outside of a lockfile"),
        ),
      ),
    ),
  );

/** @hime5 fu4-zizmor-audits.rules.audit */
export const adhocPackages: Audit = { ...meta, step: check, compositeStep: check };
