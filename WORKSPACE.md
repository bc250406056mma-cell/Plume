# Workspace Structure

## Plume application

- `apps/plume/frontend/` - React and Tauri desktop frontend
- `apps/plume/backend/` - Express API, providers, tools, and agent runtime
- `apps/plume/cli/` - Rust command-line client
- `apps/plume/agents/` - Agent definitions and role prompts
- `apps/plume/prompts/` - Shared prompt resources
- `apps/plume/tests/` - Plume application tests and fixtures

## Heretic project

- `projects/heretic/src/heretic/` - Heretic Python package
- `projects/heretic/tests/` - Python tests and model fixtures
- `projects/heretic/config*.toml` - Heretic configuration presets

## Repository support

- `.github/` - Repository automation and agent configuration
- `scripts/` - Repository-level development utilities
- `tools/` - Development utilities
- `tools/todo/` - Todo CLI and its tests
- `samples/` - Small input and integration examples
- `examples/` - Standalone sample projects and demo distributions

Generated folders, local editor state, dependencies, logs, and build output are ignored by `.gitignore`.
