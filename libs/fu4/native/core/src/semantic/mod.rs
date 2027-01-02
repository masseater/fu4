mod quote;
mod resolve;

use rustc_hash::FxHashMap;
use vpa_lintframe::languages::yaml::{
    Bump, Event, MAX_DEPTH, Mark, Parser, Properties, ScanError, Style, TOO_DEEP,
};

use crate::nesting::may_nest_too_deep;
use crate::transfer::Tables;
use quote::quote;
use resolve::resolve;

#[derive(Clone, Copy)]
enum Kind {
    Scalar,
    Sequence,
    Mapping,
    Alias,
}

#[derive(Clone, Copy)]
struct Position {
    line: u32,
    column: u32,
    offset: u32,
}

struct Problem {
    at: Position,
    message: String,
}

struct Anchor<'t> {
    name: &'t str,
    at: Position,
    node: Option<u32>,
    is_used: bool,
}

struct Node<'t> {
    kind: Kind,
    at: Position,
    anchor: Option<usize>,
    tag: &'t str,
    value: &'t str,
    style: Style,
    from: usize,
}

struct Builder<'t, 'b> {
    tables: &'b mut Tables<'t>,
    text: &'t str,
    anchors: Vec<Anchor<'t>>,
    names: FxHashMap<&'t str, usize>,
    open: Vec<Node<'t>>,
    siblings: Vec<u32>,
    problems: Vec<Problem>,
}

const fn style_code(style: Style) -> u32 {
    match style {
        Style::Plain => 0,
        Style::SingleQuoted => 1,
        Style::DoubleQuoted => 2,
        Style::Literal => 3,
        Style::Folded => 4,
    }
}

impl<'t> Builder<'t, '_> {
    fn position(&self, mark: Mark) -> Position {
        let offset = self.tables.offset(mark.byte);
        Position {
            line: mark.row as u32 + 1,
            column: offset - self.tables.offset(mark.row_start) + 1,
            offset,
        }
    }

    const fn scalar(&self, at: Position, tag: &'t str, value: &'t str) -> Node<'t> {
        Node {
            kind: Kind::Scalar,
            at,
            anchor: None,
            tag,
            value,
            style: Style::Plain,
            from: self.siblings.len(),
        }
    }

    fn define(&mut self, node: Properties<'t>, at: Position) -> Option<usize> {
        let name = node.anchor?;
        let id = self.anchors.len();
        self.anchors.push(Anchor {
            name,
            at,
            node: None,
            is_used: false,
        });
        self.names.insert(name, id);
        Some(id)
    }

    fn open(&mut self, kind: Kind, node: Properties<'t>, tag: &'static str) -> Result<(), Problem> {
        if self.open.len() == MAX_DEPTH {
            return Err(self.refusal(&ScanError {
                at: node.at,
                info: TOO_DEEP,
            }));
        }
        let at = self.position(node.at);
        let node = Node {
            kind,
            anchor: self.define(node, at),
            ..self.scalar(at, node.tag.unwrap_or(tag), "")
        };
        self.open.push(node);
        Ok(())
    }

    fn close(&mut self, node: &Node<'t>, end: usize) {
        let id = self.tables.semantic.len() as u32;
        let tag = self.tables.strings.id(node.tag);
        let value = self.tables.strings.id(node.value);
        let [start, count] = self.tables.adopt(&mut self.siblings, node.from);
        self.tables.semantic.push([
            node.kind as u32,
            tag,
            value,
            style_code(node.style),
            node.at.line,
            node.at.column,
            start,
            count,
            node.at.offset,
            self.tables.offset(end).max(node.at.offset),
        ]);
        if let Some(anchor) = node.anchor {
            self.anchors[anchor].node = Some(id);
        }
        self.place(id);
    }

    fn place(&mut self, id: u32) {
        if self.open.is_empty() {
            self.tables.semantic_root = id;
        }
        self.siblings.push(id);
    }

    fn alias(&mut self, mark: Mark, name: &'t str, end: usize) -> Result<(), Problem> {
        let Some(id) = self.names.get(name) else {
            return Err(Problem {
                at: Position {
                    line: 0,
                    column: 0,
                    offset: 0,
                },
                message: format!(
                    "could not parse as YAML: yaml: unknown anchor '{name}' referenced"
                ),
            });
        };
        let anchor = &mut self.anchors[*id];
        anchor.is_used = true;
        if let Some(node) = anchor.node {
            self.place(node);
            return Ok(());
        }
        let message = format!(
            "recursive alias {} is found. anchor was declared at line:{}, column:{}",
            quote(name),
            anchor.at.line,
            anchor.at.column
        );
        let at = self.position(mark);
        self.problems.push(Problem { at, message });
        let node = Node {
            kind: Kind::Alias,
            ..self.scalar(at, "", "")
        };
        self.close(&node, end);
        Ok(())
    }

    fn add(&mut self, event: Event<'t>, end: usize) -> Result<(), Problem> {
        match event {
            Event::Alias { at, name } => return self.alias(at, name, end),
            Event::Missing { at: mark } => {
                let mut at = self.position(mark);
                let is_after_colon = self.text.as_bytes().get(mark.byte) == Some(&b':');
                at.column += u32::from(is_after_colon);
                at.offset += u32::from(is_after_colon);
                self.close(&self.scalar(at, resolve(""), ""), mark.byte);
            }
            Event::Scalar { node, style, text } => {
                let at = self.position(node.at);
                let tag = node.tag.unwrap_or_else(|| match style {
                    Style::Plain => resolve(text),
                    _ => "!!str",
                });
                let node = Node {
                    anchor: self.define(node, at),
                    style,
                    ..self.scalar(at, tag, text)
                };
                self.close(&node, end);
            }
            Event::SequenceStart(node) => self.open(Kind::Sequence, node, "!!seq")?,
            Event::MappingStart(node) => self.open(Kind::Mapping, node, "!!map")?,
            Event::CollectionEnd => {
                if let Some(node) = self.open.pop() {
                    self.close(&node, end);
                }
            }
        }
        Ok(())
    }

    fn refusal(&self, ScanError { at, info }: &ScanError) -> Problem {
        let column = self.tables.offset(at.byte) - self.tables.offset(at.line_start);
        Problem {
            at: Position {
                line: at.line as u32,
                column,
                offset: self.tables.offset(at.byte),
            },
            message: format!("could not parse as YAML: {info}"),
        }
    }

    fn read(&mut self, parser: &mut Parser<'t>) -> Result<(), Problem> {
        while let Some(event) = parser.take().map_err(|error| self.refusal(&error))? {
            self.add(event, parser.end())?;
        }
        Ok(())
    }

    fn into_problems(self) -> Vec<Problem> {
        let unused = self
            .anchors
            .iter()
            .filter(|anchor| !anchor.is_used)
            .map(|anchor| Problem {
                at: anchor.at,
                message: format!("anchor {} is defined but not used", quote(anchor.name)),
            });
        self.problems.into_iter().chain(unused).collect()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Nesting {
    WithinLimit,
    TooDeep,
}

#[must_use]
pub fn write<'t>(tables: &mut Tables<'t>, arena: &'t Bump, text: &'t str) -> Nesting {
    let mut builder = Builder {
        tables,
        text,
        anchors: Vec::new(),
        names: FxHashMap::default(),
        open: Vec::new(),
        siblings: Vec::new(),
        problems: Vec::new(),
    };
    let mut parser = Parser::new(text, arena);
    let read = builder.read(&mut parser);
    let is_whole = read.is_ok() && parser.is_at_end();
    let problems = match read {
        Ok(()) => builder.into_problems(),
        Err(problem) => {
            *tables = Tables::new(text);
            vec![problem]
        }
    };
    for Problem { at, message } in problems {
        tables.error(at.line, at.column, arena.alloc_str(&message));
    }
    if is_whole || !may_nest_too_deep(text) {
        Nesting::WithinLimit
    } else {
        Nesting::TooDeep
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const KIND: usize = 0;
    const TAG: usize = 1;
    const VALUE: usize = 2;
    const STYLE: usize = 3;
    const LINE: usize = 4;
    const COLUMN: usize = 5;
    const CHILDREN: usize = 6;
    const CHILD_COUNT: usize = 7;
    const START: usize = 8;
    const END: usize = 9;

    fn read<T>(text: &str, look: impl FnOnce(&Tables<'_>) -> T) -> T {
        let arena = Bump::new();
        let mut tables = Tables::new(text);
        let _ = write(&mut tables, &arena, text);
        look(&tables)
    }

    fn scalars(text: &str) -> Vec<(String, String, (u32, u32))> {
        read(text, |tables| {
            tables
                .semantic
                .iter()
                .filter(|node| node[KIND] == Kind::Scalar as u32)
                .map(|node| {
                    let [tag, value] = [TAG, VALUE].map(|word| tables.strings.text(node[word]));
                    (tag, value, (node[LINE], node[COLUMN]))
                })
                .collect()
        })
    }

    fn position_of(text: &str, value: &str) -> Option<(u32, u32)> {
        scalars(text)
            .into_iter()
            .find_map(|(_, found, at)| (found == value).then_some(at))
    }

    fn problems(text: &str) -> Vec<((u32, u32), String)> {
        read(text, |tables| {
            tables
                .errors
                .iter()
                .map(|[line, column, message]| ((*line, *column), tables.strings.text(*message)))
                .collect()
        })
    }

    #[test]
    fn puts_a_sequence_at_its_first_dash_and_an_empty_entry_after_its_dash() {
        let places = |text: &str| {
            read(text, |tables| {
                tables
                    .semantic
                    .iter()
                    .filter(|node| {
                        node[KIND] == Kind::Sequence as u32
                            || tables.strings.text(node[TAG]) == "!!null"
                    })
                    .map(|node| (node[LINE], node[COLUMN]))
                    .collect::<Vec<_>>()
            })
        };
        assert_eq!(places("a:\n- b\n"), [(2, 1)]);
        assert_eq!(places("a:\n  - b\n"), [(2, 3)]);
        assert_eq!(places("a:\n-   \n  # c\n- d\n"), [(2, 2), (2, 1)]);
        assert_eq!(places("-\n- \n"), [(1, 2), (2, 2), (1, 1)]);
        assert_eq!(places("a:\n- - b\n"), [(2, 3), (2, 1)]);
    }

    fn written(text: &str) -> Vec<String> {
        let units: Vec<u16> = text.encode_utf16().collect();
        read(text, |tables| {
            tables
                .semantic
                .iter()
                .map(|node| [node[START], node[END]].map(|unit| unit as usize))
                .map(|[start, end]| String::from_utf16_lossy(&units[start..end]))
                .collect()
        })
    }

    #[test]
    fn spans_each_node_from_its_first_character_to_its_last() {
        let cases: [(&str, &[&str]); 12] = [
            ("a: b # c\n", &["a", "b", "a: b"]),
            ("é: 😀\n", &["é", "😀", "é: 😀"]),
            ("a: 'b ' \n", &["a", "'b '", "a: 'b '"]),
            ("a:\n", &["a", "", "a:"]),
            (
                "a: b\n  c\nd: 1\n",
                &["a", "b\n  c", "d", "1", "a: b\n  c\nd: 1"],
            ),
            (
                "a: |\n  b\n\n  c  \n\nd: 1\n",
                &[
                    "a",
                    "|\n  b\n\n  c  ",
                    "d",
                    "1",
                    "a: |\n  b\n\n  c  \n\nd: 1",
                ],
            ),
            ("a: |\n", &["a", "|", "a: |"]),
            (
                "a:\n- b\n-\n\nc: d\n",
                &["a", "b", "", "- b\n-", "c", "d", "a:\n- b\n-\n\nc: d"],
            ),
            (
                "a: [b, c ] # d\n",
                &["a", "b", "c", "[b, c ]", "a: [b, c ]"],
            ),
            ("[a: b , c]\n", &["a", "b", "a: b", "c", "[a: b , c]"]),
            ("{a: b}\n", &["a", "b", "{a: b}"]),
            (
                "- !!str a\n- !!str\n",
                &["!!str a", "!!str", "- !!str a\n- !!str"],
            ),
        ];
        for (text, nodes) in cases {
            assert_eq!(written(text), nodes, "{text}");
        }
    }

    fn outline(tables: &Tables<'_>, id: u32) -> String {
        let node = tables.semantic[id as usize];
        let at = format!("{}:{}", node[LINE], node[COLUMN]);
        let children: Vec<String> = tables.children[node[CHILDREN] as usize..]
            [..node[CHILD_COUNT] as usize]
            .iter()
            .map(|child| outline(tables, *child))
            .collect();
        let children = children.join(" ");
        match node[KIND] {
            kind if kind == Kind::Mapping as u32 => format!("{at}{{{children}}}"),
            kind if kind == Kind::Sequence as u32 => format!("{at}[{children}]"),
            kind if kind == Kind::Alias as u32 => format!("{at}*"),
            _ => {
                let style = ["", "'", "\"", "|", ">"][node[STYLE] as usize];
                format!("{at}{style}{:?}", tables.strings.text(node[VALUE]))
            }
        }
    }

    #[test]
    fn reads_each_node_at_its_place() {
        for (text, tree) in [
            (
                "{a, b: , ? c : d, \"e\":f, ? g, : h, ? }\n",
                r#"1:1{1:2"a" 1:3"" 1:5"b" 1:7"" 1:12"c" 1:16"d" 1:19""e" 1:23"f" 1:28"g" 1:29"" 1:32"" 1:33"h" 1:38"" 1:38""}"#,
            ),
            (
                "\"\\0\\a\\b\\t\\n\\v\\f\\r\\e\\ \\\"\\/\\\\\\N\\_\\L\\P\\u3042\\U0001f600\"\n",
                r#"1:1""\0\u{7}\u{8}\t\n\u{b}\u{c}\r\u{1b} \"/\\\u{85}\u{a0}\u{2028}\u{2029}あ😀""#,
            ),
            ("? |\n  a\n: b\n", r#"1:1{1:3|"a\n" 3:3"b"}"#),
            ("a\n\ta\n", r#"1:1"a a""#),
            ("|\n...\n", r#"1:1|"""#),
            (
                "[a:b, c::d, :e, -f, ?g]\n",
                r#"1:1[1:2"a:b" 1:7"c::d" 1:13":e" 1:17"-f" 1:21"?g"]"#,
            ),
            (
                "[a: , b: ]\n",
                r#"1:1[1:2{1:2"a" 1:4""} 1:7{1:7"b" 1:9""}]"#,
            ),
            ("k:\n  '\n \ta'\n", r#"1:1{1:1"k" 2:3'" a"}"#),
            ("a: [b,\n\tc]\n", r#"1:1{1:1"a" 1:4[1:5"b" 2:2"c"]}"#),
            ("a: |+\n\n", r#"1:1{1:1"a" 1:4|"\n"}"#),
            (">-\n ...\n ", r#"1:1>"...""#),
            ("a\n%YAML 1.1\n---\nb\n", r#"1:1"a %YAML 1.1""#),
            (
                "a: |\n    \n  \nb: c\n",
                r#"1:1{1:1"a" 1:4|"" 4:1"b" 4:4"c"}"#,
            ),
            ("-\n", r#"1:1[1:2""]"#),
            ("-\ta\n", r#"1:1[1:3"a"]"#),
            ("[|a]\n", r#"1:1[1:2"|a"]"#),
            ("[>a]\n", r#"1:1[1:2">a"]"#),
            ("&a\nb: *a\n", r#"1:1{2:1"b" 2:4*}"#),
            ("\"a\\\n\n b\"\n", r#"1:1""a\nb""#),
            ("{a:,b: c}\n", r#"1:1{1:2"a" 1:4"" 1:5"b" 1:8"c"}"#),
            ("Ａ: a\n一: b\n", r#"1:1{1:1"Ａ" 1:4"a" 2:1"一" 2:4"b"}"#),
            ("a: b\n...\n# c\n", r#"1:1{1:1"a" 1:4"b"}"#),
            ("a: b # c\nd: e\n", r#"1:1{1:1"a" 1:4"b" 2:1"d" 2:4"e"}"#),
            ("- &a\n- !b\n- *a\n", r#"1:1[1:3"" 2:3"" 1:3""]"#),
            (
                "? a\n: b\n? c\n? - d\n: - e\n",
                r#"1:1{1:3"a" 2:3"b" 3:3"c" 4:1"" 4:3[4:5"d"] 5:3[5:5"e"]}"#,
            ),
        ] {
            let found = read(text, |tables| outline(tables, tables.semantic_root));
            assert_eq!(found, tree, "{text}");
        }
    }

    const REFUSALS: &[(&str, (u32, u32), &str)] = &[
        (
            "[:[a]]\n",
            (1, 1),
            "':' may not precede any of `[{` in flow mapping",
        ),
        (
            ":\t- a\n",
            (1, 2),
            "':' must be followed by a valid YAML whitespace",
        ),
        (
            "a: b\u{feff}\n",
            (1, 4),
            "a byte order mark must not appear inside a document",
        ),
        (
            "%FOO\n\u{feff}---\na\n",
            (2, 0),
            "a byte order mark must not appear inside a document",
        ),
        (
            "---\n\u{feff}a\n",
            (2, 0),
            "a byte order mark must not appear inside a document",
        ),
        (
            "a:\n\u{feff}b: c\n",
            (2, 0),
            "a byte order mark must not appear inside a document",
        ),
        (
            "a: b # c\n  d\n",
            (1, 5),
            "comment intercepting the multiline text",
        ),
        (
            "- [a]#b\n",
            (1, 5),
            "comments must be separated from other tokens by whitespace",
        ),
        (
            ":...\n#\na\n",
            (3, 0),
            "did not find expected <document start>",
        ),
        ("a: !b !c d\n", (1, 6), "did not find expected key"),
        ("a: &b &c d\n", (1, 6), "did not find expected key"),
        ("[? ],: \n", (1, 5), "did not find expected node content"),
        (
            "[a, [b], {c: d}, e: f, ? g : h, \"i\":j, [k]: l, : m]\n",
            (1, 47),
            "did not find expected node content",
        ),
        (
            "%YAML 1.1\n%YAML 1.1\n---\na\n",
            (2, 0),
            "duplicate version directive",
        ),
        ("a: \0b\n", (1, 3), "found unprintable character"),
        (
            "a: ['b'\n: c]\n",
            (2, 0),
            "illegal placement of ':' indicator",
        ),
        ("%TAG ! {\n---\na\n", (1, 0), "invalid global tag character"),
        (
            ":\t? a\n",
            (1, 2),
            "mapping keys are not allowed in this context",
        ),
        (
            "a: b\n%YAML 1.1\n---\nb\n",
            (2, 0),
            "missing explicit document end marker before directive",
        ),
        (
            "a: [-]\n",
            (1, 4),
            "plain scalar cannot start with '-' followed by ,[]{}",
        ),
        ("a: b\nc", (3, 0), "simple key expected"),
        (
            "a:\n  b: \"c\n\td\"\n",
            (3, 0),
            "tab cannot be used as indentation",
        ),
        ("? #\n\t\n", (2, 0), "tabs disallowed in this context"),
        (
            "a:\n  b:\n  \t c\n",
            (3, 4),
            "tabs disallowed within this context (block indentation)",
        ),
        ("a: !x!y b\n", (1, 3), "the handle wasn't declared"),
        ("a: %b\n", (1, 3), "unexpected character: `%'"),
        ("a: @b\n", (1, 3), "unexpected character: `@'"),
        ("a: `b\n", (1, 3), "unexpected character: ``'"),
        (
            "%YAML\n---\na\n",
            (1, 0),
            "while scanning a YAML directive, did not find expected version number",
        ),
        (
            "? a\n\tb\n",
            (1, 2),
            "while scanning a plain scalar, found a tab",
        ),
        (
            "a: \"b\n---\nc\"\n",
            (1, 3),
            "while scanning a quoted scalar, found unexpected document indicator",
        ),
        (
            "a: |\n    \n  b\n",
            (3, 2),
            "wrongly indented line in block scalar",
        ),
    ];

    #[test]
    fn refuses_what_yaml_does_not_allow() {
        for &(text, at, message) in REFUSALS {
            let message = format!("could not parse as YAML: {message}");
            assert_eq!(problems(text), [(at, message)], "{text}");
        }
    }

    #[test]
    fn reads_a_key_of_up_to_1024_characters() {
        let keys = |key: String| {
            let text = format!("a: b\n{key}: c\n");
            read(&text, |tables| tables.errors.is_empty())
        };
        assert!(keys("k".repeat(1_024)));
        assert!(!keys("k".repeat(1_025)));
        assert!(keys(format!("'{}'", "é".repeat(1_022))));
    }

    #[test]
    fn refuses_nesting_past_the_limit() {
        let refusal = "could not parse as YAML: recursion limit exceeded".to_owned();
        let blocks = |depth: usize| problems(&format!("{}a\n", "- ".repeat(depth)));
        let flows =
            |depth: usize| problems(&format!("{}{}\n", "[".repeat(depth), "]".repeat(depth)));
        assert_eq!(blocks(250), []);
        assert_eq!(blocks(251), [((1, 500), refusal.clone())]);
        assert_eq!(flows(250), []);
        assert_eq!(flows(251), [((1, 250), refusal)]);
    }

    #[test]
    fn tells_whether_the_unread_rest_nests_past_the_limit() {
        let deep = "- ".repeat(251);
        for (text, nesting) in [
            (format!("|\n {deep}"), Nesting::WithinLimit),
            (format!("'a' b\n{}", "- ".repeat(250)), Nesting::WithinLimit),
            (format!("'a' b\n{deep}"), Nesting::TooDeep),
            (format!("a\n---\n{deep}"), Nesting::TooDeep),
            (deep, Nesting::TooDeep),
        ] {
            let found = write(&mut Tables::new(&text), &Bump::new(), &text);
            assert_eq!(found, nesting, "{text}");
        }
    }

    #[test]
    fn counts_columns_in_utf16_units() {
        for (text, value, at) in [
            ("{ é: a, b: c }", "b", (1, 9)),
            ("{ 😀: a, b: c }", "b", (1, 10)),
            ("x: 😀\n😀: |\n  b\n", "b\n", (2, 5)),
        ] {
            assert_eq!(position_of(text, value), Some(at), "{text}");
        }
    }

    #[test]
    fn places_a_block_scalar_at_its_own_header() {
        for (text, value, at) in [
            ("a: |\nb: |\n  c\n", "c\n", (2, 4)),
            ("a: |\n  one |\nb: |\n  c\n", "c\n", (3, 4)),
            ("a: |\n  one >\n\nb: |\n  c\n", "c\n", (4, 4)),
            ("a: !!str &x >-2\n  c\nb: *x\n", "c", (1, 4)),
        ] {
            assert_eq!(position_of(text, value), Some(at), "{text}");
        }
    }

    #[test]
    fn reads_a_flow_collection_or_a_quoted_text_that_goes_on_left_of_its_key() {
        for (text, value, at) in [
            ("a:\n  b: [\n    c,\n  ]\n  d: e\n", "e", (5, 6)),
            ("a:\n  b: [\nc, d\n]\n", "d", (3, 4)),
            ("a:\n  b: \"c\nd\n\n  e\"\n", "c d\ne", (2, 6)),
            ("- a: \"b\nc\"\n", "b c", (1, 6)),
            ("- - [\na]\n", "a", (2, 1)),
            ("a:\r  b: 'c\rd'\r", "c d", (1, 9)),
        ] {
            assert_eq!(position_of(text, value), Some(at), "{text}");
        }
    }

    #[test]
    fn folds_and_chomps_the_text_of_a_scalar() {
        for (text, value) in [
            ("|\n a\n  b\n\n c\n\n", "a\n b\n\nc\n"),
            (">\n a\n b\n\n c\n  d\n e\n", "a b\nc\n d\ne\n"),
            ("|+\n a\n\n", "a\n\n"),
            ("|-\n a\n\n", "a"),
            ("|2-\n   a\n", " a"),
            ("|\n a", "a"),
            (">\n a\n b", "a b"),
            ("|+\n a", "a"),
            ("|\n a\n ", "a\n"),
            ("|+\n a\n ", "a\n"),
            ("|+\n ", ""),
            ("|+\n\n ", "\n"),
            ("a\n  b\n\n  c", "a b\nc"),
            ("'it''s\n\n  x'", "it's\nx"),
            ("\"a\\x41\\u00e9\\\n  b\\tc\"", "aAéb\tc"),
        ] {
            assert_eq!(scalars(text)[0].1, value, "{text}");
        }
    }

    #[test]
    fn places_an_error_in_utf16_units_where_it_is_written() {
        for (text, at) in [
            ("{ é: ] }", (1, 7)),
            ("{ 😀: ] }", (1, 8)),
            ("a:\n  b: [\n c, ] ]\n", (3, 6)),
        ] {
            assert_eq!(problems(text)[0].0, at, "{text}");
        }
    }

    #[test]
    fn reads_a_directive_that_holds_a_character_outside_ascii() {
        for text in ["%é x\n---\na: b\n", "%\u{85}\n---\na: b\n"] {
            assert_eq!(position_of(text, "b"), Some((3, 4)), "{text}");
        }
    }

    #[test]
    fn spells_out_a_tag() {
        for (text, tag) in [
            ("!!str a", "!!str"),
            ("!a b", "!a"),
            ("! b", "!"),
            ("!<x:y> b", "x:y"),
            ("!%C3%A9 b", "!é"),
            ("!%41 b", "!A"),
            ("%TAG !e! tag:x,2000:\n---\n!e!y b", "tag:x,2000:y"),
            ("%TAG !y! tag:yaml.org,2002:\n---\n!y!int b", "!!int"),
            ("'1'", "!!str"),
            ("1", "!!int"),
        ] {
            assert_eq!(scalars(text)[0].0, tag, "{text}");
        }
    }

    #[test]
    fn shares_an_aliased_node() {
        read("a: &x 1\nb: *x\n", |tables| {
            assert_eq!((tables.semantic.len(), tables.errors.len()), (4, 0));
            let root = tables.semantic[tables.semantic_root as usize];
            assert_eq!((root[KIND], root[CHILD_COUNT]), (Kind::Mapping as u32, 4));
            let children = &tables.children[root[CHILDREN] as usize..];
            assert_eq!(children[1], children[3]);
        });
    }

    #[test]
    fn reports_the_anchors_that_do_not_fit() {
        for (text, at, message) in [
            ("- &a 1\n", (1, 3), "anchor \"a\" is defined but not used"),
            (
                "&a [*a]\n",
                (1, 5),
                "recursive alias \"a\" is found. anchor was declared at line:1, column:1",
            ),
            (
                "- *a\n",
                (0, 0),
                "could not parse as YAML: yaml: unknown anchor 'a' referenced",
            ),
        ] {
            assert_eq!(problems(text), [(at, message.to_owned())], "{text}");
        }
    }

    #[test]
    fn reads_every_short_run_of_indicators() {
        let parts = [
            "a", "- ", "? ", ": ", ":", ",", "[", "]", "{", "}", "&a ", "*a", "!t ", "|", ">-",
            "'", "\"", "\\", "#", " ", "\t", "\n", "\r", "\n  ", "---", "...\n", "%", "%é", "é",
            "\u{feff}", "\0",
        ];
        let count = parts.len();
        for run in 0..count.pow(3) {
            let digits = [run / count.pow(2), run / count, run];
            let text = digits.map(|digit| parts[digit % count]).concat();
            read(&text, |tables| {
                let nodes = tables.semantic.len() as u32;
                assert!(
                    tables.children.iter().all(|child| *child < nodes),
                    "{text:?}"
                );
                for node in &tables.semantic {
                    let end = (node[CHILDREN] + node[CHILD_COUNT]) as usize;
                    assert!(end <= tables.children.len(), "{text:?}");
                    assert!(node[LINE] > 0 && node[COLUMN] > 0, "{text:?}");
                    let units = text.encode_utf16().count() as u32;
                    assert!(node[START] <= node[END] && node[END] <= units, "{text:?}");
                }
            });
        }
    }
}
