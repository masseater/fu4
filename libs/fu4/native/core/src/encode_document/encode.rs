use vpa_lintframe::languages::yaml::{BYTE_ORDER_MARK, Bump};

use super::semantic;
use crate::concrete;
use crate::transfer::Tables;

#[must_use]
pub fn encode_document(text: &str) -> Vec<u8> {
    let text = text.strip_prefix(BYTE_ORDER_MARK).unwrap_or(text);
    let language = tree_sitter_yaml::LANGUAGE.into();
    let arena = Bump::new();
    let mut tables = Tables::new(text);
    if semantic::write(&mut tables, &arena, text) == semantic::Nesting::WithinLimit {
        concrete::write(&mut tables, &language, text);
    }
    tables.encode()
}

#[cfg(test)]
mod tests {
    use super::{BYTE_ORDER_MARK, encode_document};

    #[test]
    fn writes_both_trees_or_only_the_error() {
        let counts = |text: &str| {
            let bytes = encode_document(text);
            let (words, _) = bytes.as_chunks();
            [0, 2, 5].map(|at| u32::from_le_bytes(words[at]) > 0)
        };
        assert_eq!(counts("on: push\n"), [true, true, false]);
        assert_eq!(counts("on: [\n"), [false, true, true]);
    }

    #[test]
    fn reads_the_text_after_a_byte_order_mark() {
        let text = "on: push\njobs: [\n";
        assert_eq!(
            encode_document(&format!("{BYTE_ORDER_MARK}{text}")),
            encode_document(text)
        );
    }

    #[test]
    fn survives_nesting_that_the_syntax_tree_cannot_hold() {
        for before in ["", "a: 1\n---\n", "- *unknown\n", "- !e!x a\n", "]\n"] {
            for open in ["- ", "? ", "[", "[a: "] {
                let text = format!("{before}{}", open.repeat(20_000));
                assert!(!encode_document(&text).is_empty(), "{before}{open}");
            }
        }
    }
}
