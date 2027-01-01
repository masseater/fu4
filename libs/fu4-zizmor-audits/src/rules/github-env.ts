import { SHELL } from "@r_masseater/fu4-rule-kit/commands";
import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import {
  descendantsOfType,
  fieldOf,
  fieldTextOf,
  fieldsOf,
  isType,
  namedOfType,
  ofType,
} from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import type { Audit, AuditContext, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import { PWSH_NODE, dialectOf, maskedTreeOf, originalOf, treeOf } from "#/scripts/index.ts";
import type { Dialect, ScriptParser } from "#/scripts/index.ts";
import { hasEvent } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.github-env-meta */
const meta = { ident: "github-env", desc: "dangerous use of environment file" } as const;

/** @hime5 fu4-zizmor-audits.rules.bash-destinations */
const BASH_DESTINATIONS = new Set(["GITHUB_ENV", "GITHUB_PATH"]);

/** @hime5 fu4-zizmor-audits.rules.pwsh-destinations */
const PWSH_DESTINATIONS: readonly string[] = ["ENV:GITHUB_ENV", "ENV:GITHUB_PATH"];

/** @hime5 fu4-zizmor-audits.rules.pwsh-writers */
const PWSH_WRITERS: readonly string[] = ["out-file", "add-content", "set-content", "tee-object"];

/** @hime5 fu4-zizmor-audits.rules.cmd-destinations */
const CMD_DESTINATIONS: readonly string[] = ["GITHUB_ENV", "GITHUB_PATH"];

/** @hime5 fu4-zizmor-audits.rules.tee-command */
const TEE_COMMAND = "tee";

/** @hime5 fu4-zizmor-audits.rules.echoes */
const ECHOES = new Set(["echo", "printf"]);

/** @hime5 fu4-zizmor-audits.rules.start */
const START = 0;

/** @hime5 fu4-zizmor-audits.rules.redirect-char */
const REDIRECT = ">";

/** @hime5 fu4-zizmor-audits.rules.quote-char */
const DOUBLE_QUOTE = '"';

/** @hime5 fu4-zizmor-audits.rules.percent-char */
const PERCENT = "%";

const isPwshDestination = (text: string): boolean => {
  const upper = Str.toUpperCase(text);
  return pipe(
    PWSH_DESTINATIONS,
    Arr.some((destination) => Str.includes(destination)(upper)),
  );
};

const isPwshWriter = (text: string): boolean => {
  const lower = Str.toLowerCase(text);
  return pipe(
    PWSH_WRITERS,
    Arr.some((writer) => Str.includes(writer)(lower)),
  );
};

const isTee = (text: string): boolean => Str.includes(TEE_COMMAND)(text);

const matching =
  (predicate: (text: string) => boolean) =>
  (nodes: readonly SyntaxNode[]): readonly SyntaxNode[] =>
    pipe(
      nodes,
      Arr.filter((node) => predicate(node.text)),
    );

const variablesIn = namedOfType("variable_name");

/** @hime5 fu4-zizmor-audits.rules.bash-targets */
const BASH_TARGETS: Readonly<Record<string, (node: SyntaxNode) => readonly SyntaxNode[]>> = {
  string: (node) => pipe(node.namedChildren, Arr.flatMap(variablesIn)),
  expansion: variablesIn,
  simple_expansion: variablesIn,
};

const bashTargets = (node: SyntaxNode): readonly SyntaxNode[] =>
  pipe(
    Rec.get(BASH_TARGETS, node.type),
    Option.match({ onNone: () => [], onSome: (targets) => targets(node) }),
  );

const bashDestinations = (nodes: readonly SyntaxNode[]): readonly SyntaxNode[] =>
  matching((text) => BASH_DESTINATIONS.has(text))(pipe(nodes, Arr.flatMap(bashTargets)));

/** @hime5 fu4-zizmor-audits.rules.single-child */
const SINGLE = 1;

/** @hime5 fu4-zizmor-audits.rules.next */
const NEXT = 1;

/** @hime5 fu4-zizmor-audits.rules.runner-variables */
const RUNNER_VARIABLES = new Set([
  "GITHUB_WORKSPACE",
  "GITHUB_ACTION_PATH",
  "RUNNER_TEMP",
  "RUNNER_TOOL_CACHE",
  "HOME",
]);

const isRunnerExpansion = (node: SyntaxNode): boolean =>
  node.type === "simple_expansion" &&
  pipe(
    variablesIn(node),
    Arr.every((name) => RUNNER_VARIABLES.has(name.text)),
  );

const isStringContent = isType("string_content");

/** @hime5 fu4-zizmor-audits.rules.safe-args */
const SAFE_ARGS: Readonly<Record<string, (arg: SyntaxNode) => boolean>> = {
  word: () => true,
  raw_string: () => true,
  string: (arg) =>
    pipe(
      arg.namedChildren,
      Arr.every((child) => isStringContent(child) || isRunnerExpansion(child)),
    ),
};

const isSafeArg = (arg: SyntaxNode): boolean =>
  (arg.namedChildren.length === SINGLE && pipe(arg.namedChildren, Arr.every(isStringContent))) ||
  Option.exists(Rec.get(SAFE_ARGS, arg.type), (isSafe) => isSafe(arg));

const isStaticEcho = (command: SyntaxNode): boolean =>
  Option.exists(fieldTextOf("name")(command), (name) => ECHOES.has(name)) &&
  pipe(
    fieldsOf("argument")(command),
    Arr.filter((arg) => arg.named),
    Arr.every(isSafeArg),
  );

const isFlaggedCommand = (command: SyntaxNode): boolean =>
  command.type === "command" &&
  fieldOf("name")(command).pipe(ofType("command_name"), Option.isSome) &&
  !isStaticEcho(command);

const bashRedirects = (statement: SyntaxNode): readonly SyntaxNode[] =>
  pipe(
    statement.namedChildren,
    Arr.flatMap((command, index) => {
      if (!isFlaggedCommand(command)) {
        return [];
      }
      return pipe(
        Arr.drop(statement.namedChildren, index + NEXT),
        Arr.filter(isType("file_redirect")),
        Arr.flatMap((redirect) => bashDestinations(redirect.namedChildren)),
      );
    }),
  );

const namedMatching =
  (predicate: (text: string) => boolean) =>
  (command: SyntaxNode): boolean =>
    command.type === "command" &&
    fieldOf("name")(command).pipe(
      ofType("command_name"),
      Option.exists((name) => predicate(name.text)),
    );

const bashTees = (pipeline: SyntaxNode): readonly SyntaxNode[] =>
  pipe(
    namedOfType("command")(pipeline),
    Arr.filter(namedMatching(isTee)),
    Arr.flatMap((command) => bashDestinations(fieldsOf("argument")(command))),
  );

const pwshVariables = (node: SyntaxNode): readonly SyntaxNode[] => {
  if (node.type === "expandable_string") {
    return namedOfType("variable")(node);
  }
  return Arr.filter([node], isType("variable"));
};

const pwshArgument = (argument: SyntaxNode): readonly SyntaxNode[] =>
  pipe(
    argument.namedChildren,
    Arr.flatMap((child) => {
      if (child.type === "array_literal_expression") {
        return Arr.flatMap(namedOfType(PWSH_NODE.commandArgument)(child), (inner) =>
          pipe(inner.namedChildren, Arr.flatMap(pwshVariables)),
        );
      }
      return pwshVariables(child);
    }),
  );

const pwshRedirects = (redirection: SyntaxNode): readonly SyntaxNode[] => {
  if (fieldOf("operator")(redirection).pipe(ofType("file_redirection_operator"), Option.isNone)) {
    return [];
  }
  return pipe(
    ofType(PWSH_NODE.commandArgument)(fieldOf("destination")(redirection)),
    Option.toArray,
    Arr.flatMap((destination) => pipe(destination.namedChildren, Arr.flatMap(pwshVariables))),
    matching(isPwshDestination),
  );
};

const pwshParameterArgument = (child: SyntaxNode): readonly SyntaxNode[] => {
  if (child.type === PWSH_NODE.commandArgument) {
    return [child];
  }
  if (child.type === PWSH_NODE.commandParameter) {
    return fieldOf("value")(child).pipe(ofType(PWSH_NODE.commandArgument), Option.toArray);
  }
  return [];
};

const pwshArguments = (command: SyntaxNode): readonly SyntaxNode[] =>
  pipe(command.namedChildren, Arr.flatMap(pwshParameterArgument), Arr.flatMap(pwshArgument));

const pwshWriters = (pipeline: SyntaxNode): readonly SyntaxNode[] =>
  pipe(
    fieldsOf("elements")(pipeline),
    Arr.filter(namedMatching(isPwshWriter)),
    Arr.flatMap((command) => matching(isPwshDestination)(pwshArguments(command))),
  );

const bashWrites = (root: SyntaxNode): readonly SyntaxNode[] => [
  ...Arr.flatMap(descendantsOfType("redirected_statement")(root), bashRedirects),
  ...Arr.flatMap(descendantsOfType("pipeline")(root), bashTees),
];

const pwshWrites = (root: SyntaxNode): readonly SyntaxNode[] => [
  ...Arr.flatMap(descendantsOfType(PWSH_NODE.redirection)(root), pwshRedirects),
  ...Arr.flatMap(descendantsOfType("pipeline")(root), pwshWriters),
];

const stripLeadingQuote = (trimmed: string): string => {
  if (Str.startsWith(DOUBLE_QUOTE)(trimmed)) {
    return Str.slice(DOUBLE_QUOTE.length)(trimmed);
  }
  return trimmed;
};

const cmdDestinationAfterRedirect = (after: string): Option.Option<string> => {
  const unquoted = stripLeadingQuote(Str.trimStart(after));
  if (!Str.startsWith(PERCENT)(unquoted)) {
    return Option.none();
  }
  const rest = Str.slice(PERCENT.length)(unquoted);
  const upper = Str.toUpperCase(rest);
  return pipe(
    CMD_DESTINATIONS,
    Arr.findFirst((destination) => Str.startsWith(`${destination}${PERCENT}`)(upper)),
    Option.map((destination) => Str.slice(START, destination.length)(rest)),
  );
};

const afterRedirect = (line: string, found: number): number => {
  if (line[found + NEXT] === REDIRECT) {
    return found + NEXT + NEXT;
  }
  return found + NEXT;
};

const nextRedirect = (line: string, offset: number): Option.Option<number> =>
  pipe(
    Str.indexOf(REDIRECT)(Str.slice(offset)(line)),
    Option.map((relFound) => afterRedirect(line, offset + relFound)),
  );

const cmdLineWriteFrom = (line: string, offset: number): Option.Option<string> =>
  pipe(
    nextRedirect(line, offset),
    Option.flatMap((afterStart) =>
      Option.orElse(cmdDestinationAfterRedirect(Str.slice(afterStart)(line)), () =>
        cmdLineWriteFrom(line, afterStart),
      ),
    ),
  );

const cmdLineWrite = (line: string): Option.Option<string> => cmdLineWriteFrom(line, NEXT);

const cmdWrites = (run: string): readonly string[] =>
  pipe(Str.split("\n")(run), Arr.map(cmdLineWrite), Arr.getSomes);

/** @hime5 fu4-zizmor-audits.rules.tree-writes */
const TREE_WRITES = {
  bash: { tree: treeOf, writes: bashWrites },
  pwsh: { tree: maskedTreeOf, writes: pwshWrites },
} as const;

export const environmentWrites =
  (parse: ScriptParser) =>
  (dialect: Dialect, run: string): readonly string[] => {
    if (dialect === SHELL.cmd) {
      return cmdWrites(run);
    }
    const { tree, writes } = TREE_WRITES[dialect];
    return pipe(
      Option.toArray(tree(parse)(dialect, run)),
      Arr.flatMap(writes),
      Arr.map(originalOf(run)),
    );
  };

const check = (step: StepView, context: AuditContext): Drafts => {
  const { body } = step;
  if (body.type !== "run") {
    return [];
  }
  return pipe(
    Option.toArray(dialectOf(step)),
    Arr.flatMap((dialect) => environmentWrites(context.parseScript)(dialect, body.run)),
    Arr.map((destination) =>
      pipe(
        finding(meta),
        severity(SEVERITY.high),
        confidence(SEVERITY.low),
        atPath(
          step.location,
          primary,
          withKeys("run"),
          annotated(`write to ${destination} may allow code execution`),
        ),
      ),
    ),
  );
};

const hasDangerousTrigger = (step: StepView): boolean =>
  Option.exists(
    step.job,
    (job) =>
      hasEvent(job.workflow)(EVENT.workflow_run) ||
      hasEvent(job.workflow)(EVENT.pull_request_target),
  );

/** @hime5 fu4-zizmor-audits.rules.github-env-audit */
export const githubEnv: Audit = {
  ...meta,
  step: (step, context) => {
    if (!hasDangerousTrigger(step)) {
      return [];
    }
    return check(step, context);
  },
  compositeStep: check,
};
