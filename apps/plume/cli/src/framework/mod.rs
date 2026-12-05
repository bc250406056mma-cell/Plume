use anyhow::{anyhow, Context, Result};
use std::path::PathBuf;

pub fn repo_root() -> Result<PathBuf> {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .find(|path| path.join("package.json").is_file() && path.join("apps").is_dir())
        .ok_or_else(|| anyhow!("could not resolve Plume repository root"))?
        .canonicalize()
        .context("resolve Plume repository root")
}
