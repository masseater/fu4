mod flush_telemetry;
mod parse_sources;

pub use flush_telemetry::flush_telemetry;
pub use parse_sources::{
    ParseOptions, ParsedFile, parse_paths, parse_script, parse_text, path_exists, read_text,
};

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;
