use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use fu4_core::{ScriptLanguage, encode_document, encode_script};
use napi::JsString;
use napi::bindgen_prelude::{Buffer, Result};
use napi_derive::napi;
use rayon::prelude::*;
use tracing::info_span;

#[napi(object)]
pub struct ParsedFile {
    pub path: String,
    pub source: Option<Buffer>,
}

fn encoded_file(path: &Path) -> std::io::Result<Option<Vec<u8>>> {
    match std::fs::read_to_string(path) {
        Ok(text) => Ok(Some(encode_document(&text))),
        Err(error) if error.kind() == ErrorKind::InvalidData => Ok(None),
        Err(error) => Err(error),
    }
}

#[napi]
pub fn parse_paths(root: String, paths: Vec<String>) -> Result<Vec<ParsedFile>> {
    let base = PathBuf::from(root);
    let encoded: Vec<_> = paths
        .into_par_iter()
        .map(|path| {
            let span = info_span!("fu4.parse_file", code.file.path = path);
            (span.in_scope(|| encoded_file(&base.join(&path))), path)
        })
        .collect();
    let mut files = Vec::with_capacity(encoded.len());
    for (encoded, path) in encoded {
        match encoded {
            Ok(bytes) => files.push(ParsedFile {
                path,
                source: bytes.map(Into::into),
            }),
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => return Err(napi::Error::from_reason(format!("{path}: {error}"))),
        }
    }
    Ok(files)
}

#[napi]
pub fn parse_text(text: JsString<'_>) -> Result<Buffer> {
    let text = text.into_utf8()?;
    Ok(encode_document(text.as_str()?).into())
}

#[napi]
pub fn parse_script(language: JsString<'_>, text: JsString<'_>) -> Result<Buffer> {
    let language = language.into_utf8()?;
    let language = language.as_str()?;
    let text = text.into_utf8()?;
    let text = text.as_str()?;
    let language = ScriptLanguage::from_name(language)
        .ok_or_else(|| napi::Error::from_reason(format!("fu4 cannot parse {language} scripts")))?;
    Ok(encode_script(language, text).into())
}

#[napi]
#[must_use]
pub fn read_text(root: String, path: String) -> Option<String> {
    std::fs::read_to_string(PathBuf::from(root).join(path)).ok()
}

#[napi]
#[must_use]
pub fn path_exists(root: String, path: String) -> bool {
    PathBuf::from(root).join(path).exists()
}
