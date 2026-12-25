use tree_sitter::{Language, Node, Parser, TreeCursor};

use crate::transfer::{
    Buffer, ConcreteRecord, ERROR, EXTRA, HAS_ERROR, MISSING, NAMED, NONE, utf16_offsets,
};

fn flags(node: Node<'_>) -> u32 {
    let mut flags = 0;
    if node.is_named() {
        flags |= NAMED;
    }
    if node.is_error() {
        flags |= ERROR | HAS_ERROR;
    }
    if node.is_missing() {
        flags |= MISSING | HAS_ERROR;
    }
    if node.is_extra() {
        flags |= EXTRA;
    }
    flags
}

fn encode(buffer: &mut Buffer, cursor: &mut TreeCursor<'_>, offsets: &[u32], parent: u32) -> u32 {
    let node = cursor.node();
    let kind = buffer.string(node.kind());
    let field = cursor.field_name().map_or(NONE, |name| buffer.string(name));
    let id = buffer.concrete(ConcreteRecord {
        kind,
        flags: flags(node),
        start: offsets[node.start_byte()],
        end: offsets[node.end_byte()],
        field,
        parent,
        children: (0, 0),
    });
    let mut ids = Vec::new();
    let mut held = 0;
    if cursor.goto_first_child() {
        loop {
            let child = encode(buffer, cursor, offsets, id);
            held |= buffer.concrete_mut(child).flags & HAS_ERROR;
            ids.push(child);
            if !cursor.goto_next_sibling() {
                break;
            }
        }
        cursor.goto_parent();
    }
    let children = buffer.children(&ids);
    let record = buffer.concrete_mut(id);
    record.children = children;
    record.flags |= held;
    id
}

pub fn write(buffer: &mut Buffer, language: &Language, text: &str) {
    let mut parser = Parser::new();
    if parser.set_language(language).is_err() {
        return;
    }
    let Some(tree) = parser.parse(text, None) else {
        return;
    };
    let offsets = utf16_offsets(text);
    let mut cursor = tree.walk();
    let root = encode(buffer, &mut cursor, &offsets, NONE);
    buffer.set_concrete_root(root);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::transfer::{CONCRETE_WORDS, HEADER_WORDS};

    fn nodes(text: &str) -> Vec<Vec<u32>> {
        let mut buffer = Buffer::default();
        buffer.string(text);
        write(&mut buffer, &tree_sitter_yaml::LANGUAGE.into(), text);
        let bytes = buffer.finish();
        let words: Vec<u32> = bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|chunk| u32::from_le_bytes(*chunk))
            .collect();
        words[HEADER_WORDS..]
            .chunks(CONCRETE_WORDS)
            .take(words[3] as usize)
            .map(<[u32]>::to_vec)
            .collect()
    }

    #[test]
    fn marks_the_nodes_that_hold_an_error() {
        for (text, broken) in [("a: [1]\n", false), ("a: [1\n", true), ("a: }\n", true)] {
            let nodes = nodes(text);
            let mut holds = vec![false; nodes.len()];
            for (id, node) in nodes.iter().enumerate() {
                if node[1] & (ERROR | MISSING) != 0 {
                    let mut at = id as u32;
                    while at != NONE {
                        holds[at as usize] = true;
                        at = nodes[at as usize][5];
                    }
                }
            }
            let marked: Vec<bool> = nodes.iter().map(|node| node[1] & HAS_ERROR != 0).collect();
            assert_eq!((holds[0], &marked), (broken, &holds), "{text}");
        }
    }

    #[test]
    fn writes_the_tree_with_parents_fields_and_utf16_spans() {
        let mut buffer = Buffer::default();
        let text = "é: 1\n";
        buffer.string(text);
        write(&mut buffer, &tree_sitter_yaml::LANGUAGE.into(), text);
        let bytes = buffer.finish();
        let words: Vec<u32> = bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|chunk| u32::from_le_bytes(*chunk))
            .collect();
        let count = words[3] as usize;
        assert!(count > 3);
        assert_eq!(words[4], 0);
        let root = &words[HEADER_WORDS..HEADER_WORDS + CONCRETE_WORDS];
        assert_eq!((root[2], root[3], root[5]), (0, 5, NONE));
        let fields: Vec<u32> = (0..count)
            .map(|index| words[HEADER_WORDS + index * CONCRETE_WORDS + 4])
            .collect();
        assert!(fields.iter().any(|field| *field != NONE));
    }
}
