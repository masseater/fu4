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
  "availability.json": availability,
  "action-availability.json": actionAvailability,
  "contexts.json": contexts,
  "webhooks.json": webhooks,
  "popular-actions.json": popularActions,
  "keys.json": keys,
  "permissions.json": permissions,
  "shells.json": shells,
  "runners.json": runners,
  "action.json": actionVocabulary,
};
