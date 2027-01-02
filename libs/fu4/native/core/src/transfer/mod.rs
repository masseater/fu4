use rustc_hash::FxHashMap;

const HEADER_WORDS: usize = 7;
const SPAN_WORDS: usize = 2;
const ERROR_WORDS: usize = 3;
const RECORD_WORDS: usize = 8;
const SEMANTIC_WORDS: usize = 10;
pub const NONE: u32 = u32::MAX;

pub fn word(count: usize) -> u32 {
    u32::try_from(count).unwrap_or(NONE)
}

pub type Record = [u32; RECORD_WORDS];
pub type SemanticRecord = [u32; SEMANTIC_WORDS];

pub struct Strings<'t> {
    whole: &'t str,
    ids: FxHashMap<&'t str, u32>,
    spans: Vec<[u32; SPAN_WORDS]>,
    blob: Vec<u16>,
}

fn append(spans: &mut Vec<[u32; SPAN_WORDS]>, blob: &mut Vec<u16>, value: &str) -> u32 {
    let start = blob.len();
    if value.is_ascii() {
        blob.extend(value.bytes().map(u16::from));
    } else {
        blob.extend(value.encode_utf16());
    }
    spans.push([word(start), word(blob.len() - start)]);
    word(spans.len() - 1)
}

impl<'t> Strings<'t> {
    fn new(whole: &'t str) -> Self {
        let mut spans = Vec::new();
        let mut blob = Vec::with_capacity(whole.len() + whole.len() / 2);
        append(&mut spans, &mut blob, whole);
        Self {
            whole,
            ids: FxHashMap::default(),
            spans,
            blob,
        }
    }

    pub fn id(&mut self, value: &'t str) -> u32 {
        if value.len() == self.whole.len() && value == self.whole {
            return 0;
        }
        let Self {
            ids, spans, blob, ..
        } = self;
        *ids.entry(value)
            .or_insert_with(|| append(spans, blob, value))
    }

    #[cfg(test)]
    pub fn text(&self, id: u32) -> String {
        let [start, count] = self.spans[id as usize].map(|units| units as usize);
        String::from_utf16_lossy(&self.blob[start..][..count])
    }
}

struct Offsets(Vec<u32>);

impl Offsets {
    fn new(text: &str) -> Self {
        if text.is_ascii() {
            return Self(Vec::new());
        }
        let mut offsets = Vec::with_capacity(text.len() + 1);
        let mut units = 0;
        for character in text.chars() {
            offsets.extend(std::iter::repeat_n(units, character.len_utf8()));
            units += word(character.len_utf16());
        }
        offsets.push(units);
        Self(offsets)
    }

    fn at(&self, byte: usize) -> u32 {
        self.0.get(byte).copied().unwrap_or_else(|| word(byte))
    }
}

pub struct Tables<'t> {
    pub strings: Strings<'t>,
    pub semantic: Vec<SemanticRecord>,
    pub semantic_root: u32,
    pub concrete: Vec<Record>,
    pub concrete_root: u32,
    pub children: Vec<u32>,
    pub errors: Vec<[u32; ERROR_WORDS]>,
    offsets: Offsets,
}

impl<'t> Tables<'t> {
    #[must_use]
    pub fn new(text: &'t str) -> Self {
        Self {
            strings: Strings::new(text),
            semantic: Vec::new(),
            semantic_root: NONE,
            concrete: Vec::new(),
            concrete_root: NONE,
            children: Vec::new(),
            errors: Vec::new(),
            offsets: Offsets::new(text),
        }
    }

    pub fn offset(&self, byte: usize) -> u32 {
        self.offsets.at(byte)
    }

    pub fn adopt(&mut self, siblings: &mut Vec<u32>, from: usize) -> [u32; 2] {
        let start = self.children.len();
        self.children.extend(siblings.drain(from..));
        [word(start), word(self.children.len() - start)]
    }

    pub fn error(&mut self, line: u32, column: u32, message: &'t str) {
        let message = self.strings.id(message);
        self.errors.push([line, column, message]);
    }

    #[must_use]
    pub fn encode(&self) -> Vec<u8> {
        let header: [u32; HEADER_WORDS] = [
            word(self.semantic.len()),
            self.semantic_root,
            word(self.concrete.len()),
            self.concrete_root,
            word(self.children.len()),
            word(self.errors.len()),
            word(self.strings.spans.len()),
        ];
        let words = [
            &header,
            self.semantic.as_flattened(),
            self.concrete.as_flattened(),
            &self.children,
            self.errors.as_flattened(),
            self.strings.spans.as_flattened(),
        ];
        let count: usize = words.iter().map(|part| part.len()).sum();
        let blob = &self.strings.blob;
        let mut bytes = Vec::with_capacity(count * size_of::<u32>() + size_of_val(&blob[..]));
        for part in words {
            bytes.extend(part.iter().flat_map(|word| word.to_le_bytes()));
        }
        bytes.extend(blob.iter().flat_map(|unit| unit.to_le_bytes()));
        bytes
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(bytes: &[u8]) -> Vec<u32> {
        let (chunks, _) = bytes.as_chunks();
        chunks.iter().copied().map(u32::from_le_bytes).collect()
    }

    #[test]
    fn keeps_a_string_once_and_writes_utf16() {
        let mut tables = Tables::new("whole");
        let ids = ["é", "é", "ab", "whole"].map(|value| tables.strings.id(value));
        assert_eq!(ids, [1, 1, 2, 0]);
        let bytes = tables.encode();
        let (header, rest) = bytes.split_at(HEADER_WORDS * 4);
        assert_eq!(words(header), [0, NONE, 0, NONE, 0, 0, 3]);
        let (spans, blob) = rest.split_at(3 * SPAN_WORDS * 4);
        assert_eq!(words(spans), [0, 5, 5, 1, 6, 2]);
        assert_eq!(blob, b"w\0h\0o\0l\0e\0\xe9\0a\0b\0");
    }

    #[test]
    fn tells_a_string_of_the_same_length_from_the_whole_text() {
        let mut tables = Tables::new("whole");
        let id = tables.strings.id("other");
        assert_eq!((id, tables.strings.text(id)), (1, "other".to_owned()));
    }

    #[test]
    fn maps_byte_offsets_to_utf16_units() {
        let offsets = Offsets::new("aé😀");
        assert_eq!(offsets.0, [0, 1, 1, 2, 2, 2, 2, 4]);
        assert_eq!(Offsets::new("ascii").at(3), 3);
    }

    #[test]
    fn lays_out_records_children_and_errors() {
        let mut tables = Tables::new("k");
        let mut siblings = vec![7, 1];
        let [start, count] = tables.adopt(&mut siblings, 1);
        assert_eq!(siblings, [7]);
        tables.semantic.push([2, 0, 0, 0, 1, 1, start, count, 0, 1]);
        tables.semantic_root = 0;
        tables.error(3, 4, "bad");
        let words = words(&tables.encode());
        assert_eq!(words[..HEADER_WORDS], [1, 0, 0, NONE, 1, 1, 2]);
        assert_eq!(
            words[HEADER_WORDS..][..SEMANTIC_WORDS],
            [2, 0, 0, 0, 1, 1, 0, 1, 0, 1]
        );
        assert_eq!(words[HEADER_WORDS + SEMANTIC_WORDS..][..4], [1, 3, 4, 1]);
    }
}
