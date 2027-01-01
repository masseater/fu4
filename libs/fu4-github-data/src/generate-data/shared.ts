import { actionVocabulary } from "./action-schema.ts";
import { actionAvailability, availability } from "./availability.ts";
import { contexts } from "./contexts.ts";
import { keys } from "./keys.ts";
import { permissions } from "./permissions.ts";
import { popularActions } from "./popular.ts";
import { runners } from "./runners.ts";
import { shells } from "./shells.ts";
import { webhooks } from "./webhooks.ts";

/**
 * @hime5 fu4-github-data.generate-data.shared
 * @internal
 */
export const shared = {
  "github/availability.json": availability,
  "github/action-availability.json": actionAvailability,
  "github/contexts.json": contexts,
  "github/webhooks.json": webhooks,
  "github/popular-actions.json": popularActions,
  "github/keys.json": keys,
  "github/permissions.json": permissions,
  "github/shells.json": shells,
  "github/runners.json": runners,
  "github/action.json": actionVocabulary,
};
