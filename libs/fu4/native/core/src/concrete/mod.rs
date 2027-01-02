use tree_sitter::{Language, Parser, TreeCursor};

use crate::transfer::{NONE, Record, Tables, word};

const NAMED: u32 = 1;
const ERROR: u32 = 2;
const MISSING: u32 = 4;
const EXTRA: u32 = 8;
const HAS_ERROR: u32 = 16;

const FLAGS: usize = 1;
const CHILDREN: usize = 6;
const CHILD_COUNT: usize = 7;

const ERROR_KIND: u16 = u16::MAX;

#[derive(Clone, Copy)]
struct Kind {
    name: u32,
    flags: u32,
}

struct Open {
    id: u32,
    from: usize,
}

struct Writer<'t, 'w> {
    tables: &'w mut Tables<'t>,
    cursor: TreeCursor<'w>,
    language: &'t Language,
    kinds: Vec<Option<Kind>>,
    fields: Vec<Option<u32>>,
    has_error: bool,
}

impl Writer<'_, '_> {
    fn kind(&mut self, id: u16) -> Kind {
        let slot = usize::from(id.wrapping_add(1));
        if let Some(kind) = self.kinds[slot] {
            return kind;
        }
        let name = self.language.node_kind_for_id(id).unwrap_or_default();
        let named = u32::from(self.language.node_kind_is_named(id)) * NAMED;
        let error = u32::from(id == ERROR_KIND) * (ERROR | HAS_ERROR);
        let kind = Kind {
            name: self.tables.strings.id(name),
            flags: named | error,
        };
        self.kinds[slot] = Some(kind);
        kind
    }

    fn field(&mut self) -> u32 {
        let Some(id) = self.cursor.field_id() else {
            return NONE;
        };
        let slot = usize::from(id.get());
        if let Some(name) = self.fields[slot] {
            return name;
        }
        let name = self
            .language
            .field_name_for_id(id.get())
            .unwrap_or_default();
        let name = self.tables.strings.id(name);
        self.fields[slot] = Some(name);
        name
    }

    fn node(&mut self, parent: u32) -> u32 {
        let node = self.cursor.node();
        let Kind { name, mut flags } = self.kind(node.kind_id());
        if self.has_error && node.is_missing() {
            flags |= MISSING | HAS_ERROR;
        }
        if node.is_extra() {
            flags |= EXTRA;
        }
        let record: Record = [
            name,
            flags,
            self.tables.offset(node.start_byte()),
            self.tables.offset(node.end_byte()),
            self.field(),
            parent,
            word(self.tables.children.len()),
            0,
        ];
        self.tables.concrete.push(record);
        word(self.tables.concrete.len() - 1)
    }

    fn close(&mut self, siblings: &mut Vec<u32>, Open { id, from }: &Open) {
        let concrete = &mut self.tables.concrete;
        let held = siblings[*from..]
            .iter()
            .fold(0, |held, child| held | concrete[*child as usize][FLAGS]);
        let [start, count] = self.tables.adopt(siblings, *from);
        let record = &mut self.tables.concrete[*id as usize];
        record[FLAGS] |= held & HAS_ERROR;
        record[CHILDREN] = start;
        record[CHILD_COUNT] = count;
    }

    fn write(mut self) {
        let mut open: Vec<Open> = Vec::new();
        let mut siblings = Vec::new();
        self.tables.concrete_root = 0;
        loop {
            let mut id = self.node(open.last().map_or(NONE, |parent| parent.id));
            if self.cursor.goto_first_child() {
                let from = siblings.len();
                open.push(Open { id, from });
                continue;
            }
            loop {
                let Some(parent) = open.last() else {
                    return;
                };
                siblings.push(id);
                if self.cursor.goto_next_sibling() {
                    break;
                }
                self.close(&mut siblings, parent);
                id = parent.id;
                open.pop();
                self.cursor.goto_parent();
            }
        }
    }
}

pub fn write<'t>(tables: &mut Tables<'t>, language: &'t Language, text: &'t str) {
    let mut parser = Parser::new();
    if parser.set_language(language).is_err() {
        return;
    }
    let Some(tree) = parser.parse(text, None) else {
        return;
    };
    let writer = Writer {
        tables,
        cursor: tree.walk(),
        language,
        kinds: vec![None; language.node_kind_count() + 1],
        fields: vec![None; language.field_count() + 1],
        has_error: tree.root_node().has_error(),
    };
    writer.write();
}

#[cfg(test)]
mod tests {
    use tree_sitter::Node;

    use super::*;

    const KIND: usize = 0;
    const START: usize = 2;
    const END: usize = 3;
    const FIELD: usize = 4;
    const PARENT: usize = 5;

    fn nodes(text: &str) -> Vec<Record> {
        let language = tree_sitter_yaml::LANGUAGE.into();
        let mut tables = Tables::new(text);
        write(&mut tables, &language, text);
        tables.concrete
    }

    fn described(node: &Node<'_>, field: Option<&str>) -> (String, [bool; 5], Option<String>) {
        let flags = [
            node.is_named(),
            node.is_error(),
            node.is_missing(),
            node.is_extra(),
            node.has_error(),
        ];
        (node.kind().to_owned(), flags, field.map(str::to_owned))
    }

    #[test]
    fn gives_each_node_what_tree_sitter_knows_about_it() {
        let yaml: Language = tree_sitter_yaml::LANGUAGE.into();
        let bash: Language = tree_sitter_bash::LANGUAGE.into();
        for (language, text) in [
            (&yaml, "a: [1] # note\nb: {c: d}\n"),
            (&yaml, "a: [1\n"),
            (&yaml, "a: }\n"),
            (&bash, "if a; then\n  b # note\nfi\n"),
            (&bash, "echo $(a\n"),
            (&bash, "for x in a b; do echo \"$x\"\n"),
        ] {
            let mut tables = Tables::new(text);
            write(&mut tables, language, text);
            let mut parser = Parser::new();
            parser.set_language(language).unwrap();
            let tree = parser.parse(text, None).unwrap();
            let mut expected = Vec::new();
            let mut cursor = tree.walk();
            'walk: loop {
                expected.push(described(&cursor.node(), cursor.field_name()));
                if cursor.goto_first_child() {
                    continue;
                }
                while !cursor.goto_next_sibling() {
                    if !cursor.goto_parent() {
                        break 'walk;
                    }
                }
            }
            let written: Vec<_> = tables
                .concrete
                .iter()
                .map(|record| {
                    let flags = [NAMED, ERROR, MISSING, EXTRA, HAS_ERROR]
                        .map(|flag| record[FLAGS] & flag != 0);
                    let field = (record[FIELD] != NONE).then(|| tables.strings.text(record[FIELD]));
                    (tables.strings.text(record[KIND]), flags, field)
                })
                .collect();
            assert_eq!(written, expected, "{text}");
        }
    }

    #[test]
    fn writes_the_tree_with_parents_fields_and_utf16_spans() {
        let nodes = nodes("é: 1\n");
        assert!(nodes.len() > 3);
        assert_eq!(nodes[0][START..=END], [0, 5]);
        assert_eq!(nodes[0][PARENT], NONE);
        assert!(nodes.iter().any(|node| node[FIELD] != NONE));
        for (id, node) in nodes.iter().enumerate().skip(1) {
            assert!((node[PARENT] as usize) < id);
        }
    }
}
