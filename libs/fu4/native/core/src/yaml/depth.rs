pub const MAX_DEPTH: usize = 250;
pub const TOO_DEEP: &str = "recursion limit exceeded";

const fn is_blank(character: char) -> bool {
    matches!(character, ' ' | '\t')
}

pub fn may_nest_too_deep(text: &str) -> bool {
    let mut open: Vec<usize> = Vec::new();
    for line in text.split(['\n', '\r']) {
        let mut start = None;
        let mut follows_blank = true;
        let mut characters = line.chars().enumerate().peekable();
        while let Some((column, character)) = characters.next() {
            let precedes_blank = characters.peek().is_none_or(|(_, next)| is_blank(*next));
            let opened = match character {
                '#' if follows_blank => break,
                '-' | '?' if follows_blank && precedes_blank => Some(column),
                ':' if precedes_blank => Some(start.unwrap_or(column)),
                _ => None,
            };
            follows_blank = is_blank(character);
            if let Some(column) = opened {
                start = None;
                while open.pop_if(|outer| *outer > column).is_some() {}
                if !open.ends_with(&[column, column]) {
                    open.push(column);
                }
            } else if !follows_blank && start.is_none() {
                start = Some(column);
            }
            if open.len() > MAX_DEPTH {
                return true;
            }
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::may_nest_too_deep;

    #[test]
    fn sees_nesting_in_every_spelling() {
        let stairs = |depth: usize| {
            let lines: Vec<String> = (0..depth)
                .map(|level| format!("{}é: # - - -", " ".repeat(level)))
                .collect();
            lines.join("\n")
        };
        assert!(!may_nest_too_deep(&"- ".repeat(250)));
        assert!(may_nest_too_deep(&"- ".repeat(251)));
        assert!(may_nest_too_deep(&"? ".repeat(251)));
        assert!(!may_nest_too_deep(&stairs(250)));
        assert!(may_nest_too_deep(&stairs(251)));
        assert!(!may_nest_too_deep(
            &"a: b\nc:\n- d\n- e: [f, g]\n".repeat(300)
        ));
    }

    #[test]
    fn counts_only_what_opens_a_collection() {
        for text in ["a- ", "-a ", "a? ", "?a ", "a:b "] {
            assert!(!may_nest_too_deep(&text.repeat(251)), "{text}");
        }
        assert!(may_nest_too_deep(&format!("a# {}", "- ".repeat(251))));
        assert!(!may_nest_too_deep(&format!("a # {}", "- ".repeat(251))));
    }

    #[test]
    fn counts_a_sequence_in_the_column_of_its_key_and_a_key_from_its_first_character() {
        let levels: Vec<String> = (0..126)
            .map(|level| format!("{0}a:\n{0}-\n", " ".repeat(level)))
            .collect();
        assert!(may_nest_too_deep(&levels.concat()));
        let keys: Vec<String> = (1..252)
            .map(|length| format!("{}:\n", "a".repeat(length)))
            .collect();
        assert!(!may_nest_too_deep(&keys.concat()));
    }
}
