/** @hime5 fu4-github-data.generate-data.docs-root */
export const DOCS_ROOT = "https://raw.githubusercontent.com/github/docs/refs/heads/main";

/** @hime5 fu4-github-data.generate-data.reference */
const REFERENCE = `${DOCS_ROOT}/content/actions/reference`;

/** @hime5 fu4-github-data.generate-data.sources-contexts */
export const CONTEXTS = `${REFERENCE}/workflows-and-actions/contexts.md`;

/** @hime5 fu4-github-data.generate-data.events */
export const EVENTS = `${REFERENCE}/workflows-and-actions/events-that-trigger-workflows.md`;

/** @hime5 fu4-github-data.generate-data.standard-runners */
export const STANDARD_RUNNERS = `${REFERENCE}/runners/github-hosted-runners.md`;

/** @hime5 fu4-github-data.generate-data.larger-runners */
export const LARGER_RUNNERS = `${REFERENCE}/runners/larger-runners.md`;

/** @hime5 fu4-github-data.generate-data.self-hosted */
export const SELF_HOSTED = `${DOCS_ROOT}/content/actions/how-tos/manage-runners/self-hosted-runners/use-in-a-workflow.md`;

/** @hime5 fu4-github-data.generate-data.sources-shells */
export const SHELLS = `${DOCS_ROOT}/data/reusables/actions/supported-shells.md`;

/** @hime5 fu4-github-data.generate-data.schemas */
const SCHEMAS = "https://raw.githubusercontent.com/SchemaStore/schemastore/master/src/schemas/json";

/** @hime5 fu4-github-data.generate-data.sources-workflow-schema */
export const WORKFLOW_SCHEMA = `${SCHEMAS}/github-workflow.json`;

/** @hime5 fu4-github-data.generate-data.sources-action-schema */
export const ACTION_SCHEMA = `${SCHEMAS}/github-action.json`;

/** @hime5 fu4-github-data.generate-data.popular-seed */
export const POPULAR_SEED =
  "https://raw.githubusercontent.com/rhysd/actionlint/v1.7.12/scripts/generate-popular-actions/popular_actions.json";

export const rawFile = (path: string): string => `https://raw.githubusercontent.com/${path}`;

/** @hime5 fu4-github-data.generate-data.parser-schemas */
const PARSER_SCHEMAS =
  "https://raw.githubusercontent.com/actions/languageservices/main/workflow-parser/src";

/** @hime5 fu4-github-data.generate-data.workflow-parser-schema */
export const WORKFLOW_PARSER_SCHEMA = `${PARSER_SCHEMAS}/workflow-v1.0.json`;

/** @hime5 fu4-github-data.generate-data.action-parser-schema */
export const ACTION_PARSER_SCHEMA = `${PARSER_SCHEMAS}/action-v1.0.json`;

/** @hime5 fu4-github-data.generate-data.runner-github-context */
export const RUNNER_GITHUB_CONTEXT =
  "https://raw.githubusercontent.com/actions/runner/main/src/Runner.Worker/GitHubContext.cs";

/** @hime5 fu4-github-data.generate-data.zizmor-data */
export const ZIZMOR_DATA =
  "https://raw.githubusercontent.com/zizmorcore/zizmor/v1.34.0/crates/zizmor/data";
