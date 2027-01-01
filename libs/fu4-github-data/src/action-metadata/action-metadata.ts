/** @hime5 fu4-github-data.action-metadata.action-input */
export interface ActionInput {
  readonly name: string;
  readonly required: boolean;
  readonly deprecated: boolean;
  readonly deprecationMessage: string;
}

/** @hime5 fu4-github-data.action-metadata.popular-action */
export interface PopularAction {
  readonly name: string;
  readonly inputs: Readonly<Record<string, ActionInput>>;
  readonly outputs: Readonly<Record<string, { readonly name: string }>>;
  readonly skipInputs: boolean;
  readonly skipOutputs: boolean;
  readonly using: string;
}
