$ErrorActionPreference = "Stop"
$manifest = Join-Path $PSScriptRoot "..\Cargo.toml"
cargo build --release --manifest-path $manifest