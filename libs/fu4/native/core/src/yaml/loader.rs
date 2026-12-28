use std::borrow::Cow;
use std::collections::{BTreeMap, HashMap};
use std::rc::Rc;

use saphyr_parser::{Event, Marker, Parser, ScalarStyle, Span, Tag};

use super::resolve::resolve;
use super::{Kind, Node, Pos, Style};

#[derive(Debug, Clone)]
pub struct LoadError {
    pub pos: Pos,
    pub message: String,
}

pub struct Loaded {
    pub root: Option<Rc<Node>>,
    pub errors: Vec<LoadError>,
}

struct Anchor {
    name: String,
    pos: Pos,
    node: Option<Rc<Node>>,
    used: bool,
}

struct Frame {
    kind: Kind,
    tag: String,
    pos: Pos,
    anchor: usize,
    content: Vec<Rc<Node>>,
}

#[derive(Clone)]
struct Widened {
    spaces: usize,
    added: BTreeMap<usize, usize>,
}

impl Widened {
    fn new(text: &str) -> Self {
        let indentation = |line: &str| line.len() - line.trim_start_matches(' ').len();
        Self {
            spaces: 1 + text.lines().map(indentation).max().unwrap_or(0),
            added: BTreeMap::new(),
        }
    }

    fn spaces_before(&self, line: usize) -> usize {
        self.added.get(&line).copied().unwrap_or(0)
    }

    fn apply<'t>(&self, text: &'t str) -> Cow<'t, str> {
        if self.added.is_empty() {
            return Cow::Borrowed(text);
        }
        let line = |(index, line): (usize, &str)| {
            format!("{}{line}", " ".repeat(self.spaces_before(index + 1)))
        };
        text.split_inclusive('\n')
            .enumerate()
            .map(line)
            .collect::<String>()
            .into()
    }

    fn widen(&mut self, line: usize, lines: usize) -> bool {
        if line > lines || self.added.contains_key(&line) {
            return false;
        }
        self.added.insert(line, self.spaces);
        true
    }

    fn accept(&mut self, info: &str, line: usize, lines: usize) -> bool {
        match info {
            "invalid indentation" | "invalid indentation in flow construct" => {
                self.widen(line, lines)
            }
            "invalid indentation in quoted scalar" => (line + 1..=lines)
                .find(|next| !self.added.contains_key(next))
                .is_some_and(|next| self.widen(next, lines)),
            _ => false,
        }
    }
}

struct Source {
    chars: Vec<char>,
    line_starts: Vec<usize>,
    widened: Widened,
}

impl Source {
    fn new(text: &str, widened: Widened) -> Self {
        let chars: Vec<char> = text.chars().collect();
        let after_breaks = chars
            .iter()
            .enumerate()
            .filter(|(_, character)| **character == '\n')
            .map(|(index, _)| index + 1);
        let line_starts = std::iter::once(0).chain(after_breaks).collect();
        Self {
            chars,
            line_starts,
            widened,
        }
    }

    fn token_at(&self, index: usize) -> String {
        self.chars[index..]
            .iter()
            .skip(1)
            .take_while(|c| !c.is_whitespace() && !matches!(c, ',' | '[' | ']' | '{' | '}'))
            .collect()
    }

    fn anchor_name(&self, start: usize) -> String {
        let mut index = start;
        while index < self.chars.len() {
            match self.chars[index] {
                '&' => return self.token_at(index),
                '!' => {
                    while index < self.chars.len() && !self.chars[index].is_whitespace() {
                        index += 1;
                    }
                    while index < self.chars.len() && matches!(self.chars[index], ' ' | '\t') {
                        index += 1;
                    }
                }
                _ => break,
            }
        }
        String::new()
    }

    fn line(&self, index: usize) -> usize {
        self.line_starts.partition_point(|start| *start <= index)
    }

    fn line_start(&self, index: usize) -> usize {
        self.line_starts[self.line(index) - 1]
    }

    fn utf16_units(&self, start: usize, end: usize) -> usize {
        self.chars[start..end].iter().map(|c| c.len_utf16()).sum()
    }

    fn position(&self, index: usize) -> Pos {
        let line = self.line(index);
        let units = self.utf16_units(self.line_start(index), index);
        Pos::new(
            line,
            units.saturating_sub(self.widened.spaces_before(line)) + 1,
        )
    }

    fn error_position(&self, marker: &Marker) -> Pos {
        let end = marker.index().min(self.chars.len());
        let start = end.saturating_sub(marker.col());
        let units = self.utf16_units(start, end);
        Pos::new(
            marker.line(),
            units.saturating_sub(self.widened.spaces_before(marker.line())),
        )
    }
}

fn short_tag(tag: &Tag) -> String {
    if tag.handle == "tag:yaml.org,2002:" {
        return format!("!!{}", tag.suffix);
    }
    if tag.handle == "!!" {
        return format!("!!{}", tag.suffix);
    }
    format!("{}{}", tag.handle, tag.suffix)
}

const fn style_of(style: ScalarStyle) -> Style {
    match style {
        ScalarStyle::SingleQuoted => Style::SingleQuoted,
        ScalarStyle::DoubleQuoted => Style::DoubleQuoted,
        ScalarStyle::Literal => Style::Literal,
        ScalarStyle::Folded => Style::Folded,
        ScalarStyle::Plain => Style::Plain,
    }
}

struct Builder {
    source: Source,
    anchors: HashMap<usize, Anchor>,
    stack: Vec<Frame>,
    root: Option<Rc<Node>>,
    errors: Vec<LoadError>,
}

impl Builder {
    fn start_pos(&self, span: &Span) -> Pos {
        self.source.position(span.start.index())
    }

    fn push(&mut self, node: Rc<Node>) {
        match self.stack.last_mut() {
            Some(frame) => frame.content.push(node),
            None => {
                if self.root.is_none() {
                    self.root = Some(node);
                }
            }
        }
    }

    fn define(&mut self, id: usize, pos: Pos, start: usize) {
        if id == 0 {
            return;
        }
        let name = self.source.anchor_name(start);
        self.anchors.insert(
            id,
            Anchor {
                name,
                pos,
                node: None,
                used: false,
            },
        );
    }

    fn complete(&mut self, id: usize, node: &Rc<Node>) {
        if let Some(anchor) = self.anchors.get_mut(&id) {
            anchor.node = Some(Rc::clone(node));
        }
    }

    fn scalar(
        &mut self,
        value: &str,
        style: ScalarStyle,
        id: usize,
        tag: Option<&Tag>,
        span: &Span,
    ) {
        let style = style_of(style);
        let start = span.start.index();
        let mut pos = self.start_pos(span);
        let empty = value.is_empty() && style == Style::Plain && tag.is_none() && id == 0;
        if empty && start == span.end.index() && self.source.chars.get(start) == Some(&':') {
            pos.col += 1;
        }
        self.define(id, pos, start);
        let tag = match tag {
            Some(tag) => short_tag(tag),
            None if style == Style::Plain => resolve(value).to_owned(),
            None => "!!str".to_owned(),
        };
        let node = Rc::new(Node {
            kind: Kind::Scalar,
            tag,
            value: value.to_owned(),
            style,
            pos,
            content: Vec::new(),
        });
        self.complete(id, &node);
        self.push(node);
    }

    fn open(&mut self, kind: Kind, id: usize, tag: Option<&Tag>, span: &Span) {
        let pos = self.start_pos(span);
        self.define(id, pos, span.start.index());
        let tag = tag.map_or_else(
            || {
                if kind == Kind::Sequence {
                    "!!seq"
                } else {
                    "!!map"
                }
                .to_owned()
            },
            short_tag,
        );
        self.stack.push(Frame {
            kind,
            tag,
            pos,
            anchor: id,
            content: Vec::new(),
        });
    }

    fn close(&mut self) {
        let Some(frame) = self.stack.pop() else {
            return;
        };
        let node = Rc::new(Node {
            kind: frame.kind,
            tag: frame.tag,
            value: String::new(),
            style: Style::Plain,
            pos: frame.pos,
            content: frame.content,
        });
        self.complete(frame.anchor, &node);
        self.push(node);
    }

    fn alias(&mut self, id: usize, span: &Span) {
        let pos = self.start_pos(span);
        let Some(anchor) = self.anchors.get_mut(&id) else {
            return;
        };
        anchor.used = true;
        if let Some(node) = &anchor.node {
            let node = Rc::clone(node);
            self.push(node);
            return;
        }
        let message = format!(
            "recursive alias {} is found. anchor was declared at line:{}, column:{}",
            crate::text::quote(&anchor.name),
            anchor.pos.line,
            anchor.pos.col
        );
        self.errors.push(LoadError { pos, message });
        self.push(Rc::new(Node {
            kind: Kind::Alias,
            tag: String::new(),
            value: String::new(),
            style: Style::Plain,
            pos,
            content: Vec::new(),
        }));
    }
}

fn scan_error(source: &Source, info: &str, index: usize, pos: Pos) -> LoadError {
    if info.contains("unknown anchor") {
        let name = source.token_at(index);
        return LoadError {
            pos: Pos::new(0, 0),
            message: format!("could not parse as YAML: yaml: unknown anchor '{name}' referenced"),
        };
    }
    let message = info
        .strip_prefix("while parsing a block mapping, ")
        .or_else(|| info.strip_prefix("while parsing a block collection, "))
        .or_else(|| info.strip_prefix("while parsing a flow sequence, "))
        .or_else(|| info.strip_prefix("while parsing a flow mapping, "))
        .or_else(|| info.strip_prefix("while parsing a node, "))
        .unwrap_or(info);
    LoadError {
        pos,
        message: format!("could not parse as YAML: {message}"),
    }
}

struct Failure {
    info: String,
    line: usize,
    error: LoadError,
}

#[must_use]
pub fn load(text: &str) -> Loaded {
    let lines = text.lines().count();
    let mut widened = Widened::new(text);
    loop {
        match load_widened(&widened.apply(text), widened.clone()) {
            Ok(loaded) => return loaded,
            Err(failure) => {
                if !widened.accept(&failure.info, failure.line, lines) {
                    return Loaded {
                        root: None,
                        errors: vec![failure.error],
                    };
                }
            }
        }
    }
}

fn load_widened(text: &str, widened: Widened) -> Result<Loaded, Failure> {
    let mut builder = Builder {
        source: Source::new(text, widened),
        anchors: HashMap::new(),
        stack: Vec::new(),
        root: None,
        errors: Vec::new(),
    };
    let mut parser = Parser::new_from_str(text);
    let mut documents = 0;
    while let Some(result) = parser.next_event() {
        let (event, span) = match result {
            Ok(pair) => pair,
            Err(error) => {
                let marker = error.marker();
                let pos = builder.source.error_position(marker);
                return Err(Failure {
                    info: error.info().to_owned(),
                    line: marker.line(),
                    error: scan_error(&builder.source, error.info(), marker.index(), pos),
                });
            }
        };
        match event {
            Event::DocumentStart(_) => {
                documents += 1;
                if documents > 1 {
                    break;
                }
            }
            Event::DocumentEnd | Event::StreamEnd => {
                if documents >= 1 || matches!(event, Event::StreamEnd) {
                    break;
                }
            }
            Event::Scalar(value, style, id, tag) => {
                let tag = tag.as_ref().map(Cow::as_ref);
                builder.scalar(&value, style, id, tag, &span);
            }
            Event::SequenceStart(id, tag) => {
                builder.open(Kind::Sequence, id, tag.as_ref().map(Cow::as_ref), &span);
            }
            Event::MappingStart(id, tag) => {
                builder.open(Kind::Mapping, id, tag.as_ref().map(Cow::as_ref), &span);
            }
            Event::SequenceEnd | Event::MappingEnd => builder.close(),
            Event::Alias(id) => builder.alias(id, &span),
            Event::StreamStart | Event::Nothing => {}
        }
    }
    let mut unused: Vec<&Anchor> = builder.anchors.values().filter(|a| !a.used).collect();
    unused.sort_by_key(|a| a.pos);
    let mut errors = builder.errors.clone();
    errors.extend(unused.into_iter().map(|anchor| LoadError {
        pos: anchor.pos,
        message: format!(
            "anchor {} is defined but not used",
            crate::text::quote(&anchor.name)
        ),
    }));
    Ok(Loaded {
        root: builder.root,
        errors,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn position_of(text: &str, value: &str) -> Pos {
        fn find(node: &Node, value: &str) -> Option<Pos> {
            if node.value == value {
                return Some(node.pos);
            }
            node.content.iter().find_map(|child| find(child, value))
        }
        load(text)
            .root
            .and_then(|root| find(&root, value))
            .expect("the document has the value")
    }

    #[test]
    fn counts_columns_in_utf16_units() {
        assert_eq!(position_of("{ é: a, b: c }", "b"), Pos::new(1, 9));
        assert_eq!(position_of("{ 😀: a, b: c }", "b"), Pos::new(1, 10));
        assert_eq!(position_of("x: 😀\n😀: |\n  b\n", "b\n"), Pos::new(2, 5));
    }

    #[test]
    fn places_a_block_scalar_at_its_own_header() {
        for text in [
            "a: |\nb: |\n  c\n",
            "a: |\n  one |\nb: |\n  c\n",
            "a: |\n  one >\n\nb: |\n  c\n",
        ] {
            let line = text.lines().count() - 1;
            assert_eq!(position_of(text, "c\n"), Pos::new(line, 4), "{text}");
        }
        assert_eq!(
            position_of("a: !!str &x >-2\n  c\nb: *x\n", "c"),
            Pos::new(1, 4)
        );
    }

    #[test]
    fn reads_a_flow_collection_or_a_quoted_text_that_goes_on_left_of_its_key() {
        assert_eq!(
            position_of("a:\n  b: [\n    c,\n  ]\n  d: e\n", "e"),
            Pos::new(5, 6)
        );
        assert_eq!(position_of("a:\n  b: [\nc, d\n]\n", "d"), Pos::new(3, 4));
        assert_eq!(
            position_of("a:\n  b: \"c\nd\n\n  e\"\n", "c d\ne"),
            Pos::new(2, 6)
        );
    }

    #[test]
    fn places_an_error_on_a_line_left_of_its_key_where_it_is_written() {
        let errors = load("a:\n  b: [\n c, ] ]\n").errors;
        assert_eq!(errors.len(), 1);
        assert_eq!(errors[0].pos.line, 3);
        assert!(errors[0].pos.col <= 7, "{:?}", errors[0].pos);
    }

    #[test]
    fn counts_the_column_of_an_error_in_utf16_units() {
        let column_of = |text: &str| load(text).errors[0].pos.col;
        assert_eq!(column_of("{ é: ] }"), 7);
        assert_eq!(column_of("{ 😀: ] }"), 8);
    }
}
