use std::borrow::Cow;

pub fn resolve(value: &str) -> &'static str {
    let Some(first) = value.bytes().next() else {
        return "!!null";
    };
    match value {
        "true" | "True" | "TRUE" | "false" | "False" | "FALSE" => return "!!bool",
        "~" | "null" | "Null" | "NULL" => return "!!null",
        ".nan" | ".NaN" | ".NAN" | ".inf" | ".Inf" | ".INF" | "+.inf" | "+.Inf" | "+.INF"
        | "-.inf" | "-.Inf" | "-.INF" | "-0" | "-0.0" => return "!!float",
        "<<" => return "!!merge",
        _ => {}
    }
    match first {
        b'.' if is_float(value) => "!!float",
        b'+' | b'-' | b'0'..=b'9' => resolve_number(value),
        _ => "!!str",
    }
}

fn resolve_number(value: &str) -> &'static str {
    if is_timestamp(value) {
        return "!!timestamp";
    }
    let plain = if value.contains('_') {
        Cow::Owned(value.replace('_', ""))
    } else {
        Cow::Borrowed(value)
    };
    if is_int(&plain) {
        "!!int"
    } else if is_float(&plain) {
        "!!float"
    } else {
        "!!str"
    }
}

fn unsigned(text: &str) -> &str {
    text.strip_prefix(['+', '-']).unwrap_or(text)
}

fn is_digits(text: &str) -> bool {
    text.bytes().all(|byte| byte.is_ascii_digit())
}

fn is_int(text: &str) -> bool {
    let body = unsigned(text);
    let (radix, digits) = match body.as_bytes() {
        [b'0', b'x' | b'X', ..] => (16, &body[2..]),
        [b'0', b'o' | b'O', ..] => (8, &body[2..]),
        [b'0', b'b' | b'B', ..] => (2, &body[2..]),
        [b'0', _, ..] => (8, &body[1..]),
        _ => (10, body),
    };
    let greatest = if text.starts_with('-') {
        i64::MIN.unsigned_abs()
    } else {
        u64::MAX
    };
    !digits.starts_with('+')
        && u64::from_str_radix(digits, radix).is_ok_and(|magnitude| magnitude <= greatest)
}

fn is_float(text: &str) -> bool {
    let body = unsigned(text);
    let (number, exponent) = body
        .split_once(['e', 'E'])
        .map_or((body, None), |(number, exponent)| {
            (number, Some(unsigned(exponent)))
        });
    let (whole, fraction) = number.split_once('.').unwrap_or((number, ""));
    is_digits(whole)
        && is_digits(fraction)
        && !(whole.is_empty() && fraction.is_empty())
        && exponent.is_none_or(|digits| !digits.is_empty() && is_digits(digits))
}

fn is_timestamp(text: &str) -> bool {
    let year = text.bytes().take_while(u8::is_ascii_digit).count();
    if year != 4 || text.as_bytes().get(4) != Some(&b'-') {
        return false;
    }
    let rest = &text[5..];
    let (date, time) = match rest.split_once(['T', 't', ' ']) {
        Some((date, time)) => (date, Some(time)),
        None => (rest, None),
    };
    let is_date = date
        .split_once('-')
        .is_some_and(|(month, day)| is_within(month, 1, 12) && is_within(day, 1, 31));
    is_date && time.is_none_or(is_clock)
}

fn is_clock(time: &str) -> bool {
    let time = time.trim_end_matches('Z');
    let clock = time.split(['+', '-']).next().unwrap_or(time);
    let mut fields = clock.split(':');
    let mut next_field = || fields.next().unwrap_or("");
    let (hour, minute, second) = (next_field(), next_field(), next_field());
    is_within(hour, 0, 23)
        && is_within(minute, 0, 59)
        && is_within(second.split('.').next().unwrap_or(second), 0, 59)
}

fn is_within(text: &str, least: u32, most: u32) -> bool {
    text.len() <= 2
        && is_digits(text)
        && text
            .parse()
            .is_ok_and(|value| (least..=most).contains(&value))
}

#[cfg(test)]
mod tests {
    use super::resolve;

    #[test]
    fn resolves_like_go_yaml() {
        for (tag, values) in [
            (
                "!!str",
                [
                    "on",
                    "yes",
                    "-",
                    "1.2.3",
                    "0b2",
                    "1e",
                    ".",
                    ".a",
                    "2021-13-02",
                    "1-2--01-02",
                    "2021-01-02 3",
                    "2021-01-02 24:00:00",
                    "2021-01-02 23:60:00",
                    "2021-01-02 23:59:60",
                ]
                .as_slice(),
            ),
            ("!!bool", &["true", "FALSE"]),
            ("!!null", &["", "~", "null"]),
            (
                "!!int",
                &[
                    "12",
                    "0x1F",
                    "0b11",
                    "0o17",
                    "017",
                    "1_000",
                    "-9223372036854775808",
                    "18446744073709551615",
                ],
            ),
            (
                "!!float",
                &[
                    "1.5",
                    ".5",
                    ".nan",
                    "-.inf",
                    "-0",
                    "1.",
                    "1e3",
                    "3.10",
                    "08",
                    "18446744073709551616",
                ],
            ),
            (
                "!!timestamp",
                &[
                    "2021-01-02",
                    "2021-1-2T03:04:05.6Z",
                    "2021-01-02 3:4:5+09:00",
                ],
            ),
            ("!!merge", &["<<"]),
        ] {
            for value in values {
                assert_eq!(resolve(value), tag, "{value}");
            }
        }
    }
}
