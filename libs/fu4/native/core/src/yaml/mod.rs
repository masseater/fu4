mod bytes;
mod depth;
mod parser;
mod scanner;

pub use bytes::BYTE_ORDER_MARK;
pub use depth::{MAX_DEPTH, TOO_DEEP, may_nest_too_deep};
pub use parser::{Event, Parser, Properties};
pub use scanner::{Mark, ScanError, Style};
