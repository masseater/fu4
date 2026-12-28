use fu4::{Context, Documents, Finding, InputKind, NoOptions, Refused, Rule, plugin};

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

pub struct WorkflowName;

impl Rule for WorkflowName {
    type Read = Documents;
    type Options = NoOptions;
    const NAME: &'static str = "workflow-name";
    const DESCRIPTION: &'static str = "A workflow sets its name";

    fn check(&self, context: &mut Context<'_, Self>) -> Result<(), Refused> {
        for document in &context.read().documents {
            let is_unnamed = document.yaml.as_ref().is_some_and(|yaml| {
                yaml.children
                    .iter()
                    .step_by(2)
                    .all(|key| key.value != "name")
            });
            if document.kind == InputKind::Workflow && is_unnamed {
                context.report(Finding {
                    file: document.path.clone(),
                    line: Some(1),
                    column: Some(1),
                    message: "the workflow has no name".to_owned(),
                    ..Finding::default()
                });
            }
        }
        Ok(())
    }
}

plugin!(WorkflowName);
