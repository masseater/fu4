use fu4::{Context, Documents, Finding, InputKind, Rule, plugin};

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

pub struct WorkflowName;

impl Rule for WorkflowName {
    type Read = Documents;
    const NAME: &'static str = "workflow-name";
    const DESCRIPTION: &'static str = "A workflow sets its name";

    fn check(&self, context: &mut Context<'_, Self::Read>) {
        let found: Vec<Finding> = context
            .read()
            .documents
            .iter()
            .filter(|document| document.kind == InputKind::Workflow)
            .filter_map(|document| document.yaml.as_ref().map(|yaml| (document, yaml)))
            .filter(|(_, yaml)| {
                yaml.children
                    .iter()
                    .step_by(2)
                    .all(|key| key.value != "name")
            })
            .map(|(document, _)| Finding {
                file: document.path.clone(),
                line: Some(1),
                column: Some(1),
                message: "the workflow has no name".to_owned(),
                ..Finding::default()
            })
            .collect();
        for finding in found {
            context.report(finding);
        }
    }
}

plugin!(WorkflowName);
