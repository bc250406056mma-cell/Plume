# Plume Code

Plume Code is a monorepo containing the Plume AI coding assistant and the
independent Heretic language-model research project.

## Projects

- [`apps/plume/`](apps/plume/) - Plume desktop application, API backend, CLI,
  agents, prompts, and application tests.
- [`apps/plume/mobile/`](apps/plume/mobile/) - Flutter Android app and its Dart
  workspace backend.
- [`projects/heretic/`](projects/heretic/) - Heretic Python package, tests,
  model fixtures, and configuration presets.
- [`tools/`](tools/) and [`scripts/`](scripts/) - Repository-level utilities.
- [`examples/`](examples/) and [`samples/`](samples/) - Example projects and
  integration samples.

## Plume

Install the JavaScript workspace dependencies and start the application:

```powershell
npm install
if (-not (Test-Path apps/plume/backend/.env)) {
  Copy-Item apps/plume/backend/.env.example apps/plume/backend/.env
}
npm run dev
```

Set provider credentials in `apps/plume/backend/.env`. To run only one side:

```powershell
npm run dev:backend
npm run dev:frontend
```

Build both workspaces with `npm run build`. Run the Rust CLI with:

```powershell
cargo run --manifest-path apps/plume/cli/Cargo.toml -- --help
```

## Heretic

Heretic uses `uv` for Python dependency management:

```powershell
uv sync --project projects/heretic
uv run --project projects/heretic heretic --help
```

Configuration presets are in `projects/heretic/config.default.toml` and
`projects/heretic/config.*.toml`. See
[`projects/heretic/README.md`](projects/heretic/README.md) for project details.
