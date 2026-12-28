use serde::Deserialize;

pub use vpa_lintframe::{Context, Finding, NoOptions, Refused, Rule, plugin};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum InputKind {
    Workflow,
    Action,
    Dependabot,
    PreCommit,
}

#[derive(Debug, Deserialize)]
pub struct ParseError {
    pub line: u32,
    pub column: u32,
    pub message: String,
}

#[derive(Debug, Deserialize)]
pub struct YamlNode {
    pub kind: String,
    pub tag: String,
    pub value: String,
    pub style: String,
    pub line: u32,
    pub column: u32,
    pub start: usize,
    pub end: usize,
    pub children: Vec<Self>,
}

#[derive(Debug, Deserialize)]
pub struct SyntaxFlags {
    pub error: bool,
    pub missing: bool,
    pub extra: bool,
}

#[derive(Debug, Deserialize)]
pub struct SyntaxNode {
    #[serde(rename = "type")]
    pub kind: String,
    pub named: bool,
    pub flags: SyntaxFlags,
    pub start: usize,
    pub end: usize,
    pub field: Option<String>,
    pub children: Vec<Self>,
}

#[derive(Debug, Deserialize)]
pub struct Document {
    pub path: String,
    pub kind: InputKind,
    pub errors: Vec<ParseError>,
    pub yaml: Option<YamlNode>,
    pub syntax: Option<SyntaxNode>,
}

#[derive(Debug, Deserialize)]
pub struct Documents {
    pub documents: Vec<Document>,
}
