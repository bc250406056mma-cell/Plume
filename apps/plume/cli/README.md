# Plume CLI

A standalone Rust command-line client for the Plume backend. It requires Rust 2021 support; Cargo downloads the dependencies on the first build.

## Start the backend

From the repository root, run `npm run dev:backend` in another terminal. The CLI connects to `http://127.0.0.1:3001` by default.

## Use

```powershell
cargo run --manifest-path apps/plume/cli/Cargo.toml -- --help
cargo run --manifest-path apps/plume/cli/Cargo.toml -- api GET /api/health
cargo run --manifest-path apps/plume/cli/Cargo.toml -- debug agents
cargo run --manifest-path apps/plume/cli/Cargo.toml -- serve
cargo run --manifest-path apps/plume/cli/Cargo.toml -- service start
cargo run --manifest-path apps/plume/cli/Cargo.toml -- service status
cargo run --manifest-path apps/plume/cli/Cargo.toml -- service stop
cargo run --manifest-path apps/plume/cli/Cargo.toml -- doctor
cargo run --manifest-path apps/plume/cli/Cargo.toml -- models
cargo run --manifest-path apps/plume/cli/Cargo.toml -- models gemini
cargo run --manifest-path apps/plume/cli/Cargo.toml -- chat "Explain this project"
cargo run --manifest-path apps/plume/cli/Cargo.toml -- --workspace "F:\Projects\sample" --mode agent
```

Running `cargo run --manifest-path apps/plume/cli/Cargo.toml` starts an interactive chat. Use `/model <id>`, `/mode <mode>`, `/workspace <path>`, `/clear`, and `/exit` inside the session. Agent tool approvals default to `ask`; choose `y` to allow once, `a` to allow that tool for the current backend session, or `n` to deny.

Set `PLUME_API_URL` to connect to another backend, or pass `--api-url <url>`. The CLI also accepts `--permissions auto` for trusted local workflows; this bypasses the confirmation prompts.

Build an installable executable with `cargo build --release --manifest-path apps/plume/cli/Cargo.toml`. The binary is written to `apps/plume/cli/target/release/plume.exe` on Windows.

On Windows, run `apps\plume\cli\script\build.ps1` to build and `apps\plume\cli\bin\plume.cmd` to launch the release binary. Rust source is organized under `apps\plume\cli\src\commands`, `apps\plume\cli\src\framework`, and `apps\plume\cli\src\services`.
