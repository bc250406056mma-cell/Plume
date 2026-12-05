# Plume mobile Dart backend

This Shelf service is the Dart API backend copied into the mobile app tree. Its
working directory and all mobile-related Dart backend files are under
`apps/plume/mobile/backend`.

## Run locally

From the repository root in PowerShell:

```powershell
Set-Location .\apps\plume\mobile\backend
dart pub get
$env:PLUME_BIND_HOST = '127.0.0.1'
$env:PORT = '8080'
dart run bin/server.dart
```

The server listens on `http://127.0.0.1:8080`. To use another workspace or
data directory, set `PLUME_WORKSPACE_ROOT` and `PLUME_DATA_DIR` before starting
it. The data directory stores conversations and `memory.json`.

The process reads configuration from its environment; it does not load a
`.env` file. Chat requires `PLUME_LLM_API_KEY`; an optional
`PLUME_LLM_CHAT_URL` must be HTTPS. `PLUME_LLM_MODELS` optionally supplies a
comma- or newline-separated model catalog; otherwise the catalog uses
`PLUME_LLM_MODEL`. API responses expose configured model and provider
identifiers, but never return the API key or chat URL. Do not put secret values
in source control or documentation.

The default bind address is loopback. Binding to a non-loopback IP requires
`PLUME_API_TOKEN` with at least 24 characters. Send it as
`Authorization: Bearer <token>`. Requests from browser origins are limited to
the local development origins and `tauri://localhost`.

## Implemented API routes

| Method | Route | Behavior |
| --- | --- | --- |
| `GET` | `/` | Service name and route overview |
| `GET` | `/api/health` | Health status |
| `GET` | `/api/providers` | Provider summaries (`id`, `name`, `modelCount`) |
| `GET` | `/api/providers/available` | Available provider summaries |
| `GET` | `/api/models` | Configured model catalog |
| `GET` | `/api/providers/{provider}` | Non-secret provider configuration summary |
| `GET` | `/api/providers/{provider}/config` | Alias for provider configuration summary |
| `GET` | `/api/providers/{provider}/models` | Configured model records for the provider |
| `POST` | `/api/chat` | Validates and completes a bounded chat request |
| `GET` | `/api/workspace` | Workspace summary |
| `GET` | `/api/workspace/tree` | Lists a workspace directory |
| `POST` | `/api/workspace/tree` | Bounded desktop-compatible tree listing; root stays inside workspace |
| `GET` | `/api/workspace/files` | Alias for workspace tree listing |
| `GET` | `/api/workspace/metadata` | File/directory type, size, and timestamps |
| `GET` | `/api/workspace/search` | Bounded case-insensitive filename and text search |
| `POST` | `/api/workspace/read` | Reads a text file (up to 2 MB) |
| `POST` | `/api/workspace/write` | Writes a file into an existing workspace directory |
| `POST`, `PATCH`, `DELETE` | `/api/workspace/folders` | Create, rename, and delete empty folders |
| `GET` | `/api/fs/list` | Lists child folders inside the configured workspace |
| `POST` | `/api/folders` | Desktop-compatible folder creation with a contained parent |
| `GET`, `POST` | `/api/conversations` | Lists or creates conversations |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/conversations/{id}` | Fetches, updates, or deletes one conversation |
| `GET`, `POST` | `/api/memory` | Lists or stores memory records |
| `DELETE` | `/api/memory/{id}` | Deletes a memory record |
| `GET`, `PUT` | `/api/settings?deviceId={id}` | Reads or saves non-secret settings for one device |
| `GET` | `/api/projects` | Discovers direct child folders containing common project markers |
| `GET` | `/api/project` | Returns the configured workspace project name |
| `GET` | `/api/git/status` | Read-only Git status for the configured workspace |
| `GET` | `/api/git/repository` | Repository availability and current branch |
| `GET` | `/api/git/branches` | Read-only local branch list |
| `GET` | `/api/git/diff` | Bounded staged/unstaged diff, optionally scoped to a contained path |
| `POST` | `/api/git/status` | Desktop-compatible `{branch, files}` status |
| `POST` | `/api/git/diff` | Desktop-compatible single-file diff, confined to the repository |
| `GET` | `/api/shell/default-cwd` | Returns the configured workspace path |
| `POST` | `/api/shell` | Returns `501`; shell execution is disabled |
| `POST` | `/api/shell/cancel` | Returns `{ok:false}` because no shell jobs can run |
| `GET` | `/api/shell/status` | Reports that shell execution is disabled |
| `GET` | `/api/tts/status` | Reports text-to-speech configuration status |

Workspace file paths are relative to the configured root. Absolute paths,
traversal, and symlinks resolving outside that root are rejected. The
desktop-compatibility directory/Git routes accept absolute inputs only after
canonical containment checks. Conversation and memory IDs are restricted to a
safe character set. Non-loopback binding is protected by the token check in
`bin/server.dart`. Folder mutations reject symlinked paths, rename within the
existing parent, and delete only empty directories.
Settings are stored per device under the configured data directory. Secret-like
fields (API keys, tokens, passwords, credentials) are rejected; provider keys
belong in the app's secure device storage. Device IDs allow only letters,
digits, underscores, and hyphens.
Search limits work to 5,000 entries, 8 MiB of file content, and 100 results.
Git is invoked with fixed argument lists (not through a shell), a timeout, and
a 1 MiB output cap. Git `repoPath` and file paths may be relative or absolute
only when their canonical location remains inside the configured workspace.

## Mobile limitations / missing API behavior

- `POST /api/shell` and `/api/shell/execute` return `501 Not Implemented`;
  arbitrary command execution is deliberately not exposed by this mobile
  backend.
- `POST /api/tts` and `POST /api/tts/synthesize` return `501 Not Implemented`
  until a mobile-compatible speech provider is configured.
- The provider-specific desktop TTS routes
  (`/api/tts/elevenlabs/status`, `/api/tts/elevenlabs/voices`,
  `/api/tts/elevenlabs`, `/api/tts/edge/voices`, and `/api/tts/edge`) are not
  implemented in this slice.
- Git routes are read-only: branch creation/switching, staging, commit, push,
  pull, and other repository mutations are not implemented.
- The desktop model catalog is not cloned: `/api/catalog`,
  `/api/catalog/all`, `/api/catalog/free`, `/api/catalog/coding`,
  `/api/catalog/reasoning`, `/api/catalog/search`,
  `/api/catalog/recommend`, `/api/catalog/:id`, `/api/catalog/estimate`,
  `/api/catalog/refresh`, and the legacy `/api/models/dev*` routes are absent.
  Mobile provider/model responses currently describe configured identifiers
  only; pricing and catalog metadata are not available.
- The provider/model catalog is read-only. Provider management and credential
  updates are not implemented.
- Memory supports list/create/delete only; single-item fetch and update routes
  are not implemented.
- Workspace folder CRUD is limited to create/rename/empty-folder delete; file
  deletion and other recursive/destructive operations are not implemented.
  Project routes discover folders and report the configured root; project
  creation, deletion, and launch operations are absent.
- Chat is request/response only; streaming and tool/function-call behavior is
  not implemented.
- Other desktop routes not covered here include `/api/browse`,
  `/api/permission`, `/api/decision`, `/api/memory/:userId*`,
  `/api/workspace/root`, `/api/workspace/raw`, `/api/inspect`,
  `/api/project-index`, `POST /api/projects`, `/api/repos`,
  `/api/repos/delete`, `/api/dialog/folder`, `/api/complete`, `/api/suggest`,
  `/api/download/:filename`, `/api/files`, `/api/run-cpp`,
  `/api/create-pdf`, and `/api/create-excel`. The desktop provider registry can
  also expose providers beyond this mobile backend's single OpenAI-compatible
  configuration.
- This remains a bounded mobile route slice; unlisted desktop routes and
  response details have not been claimed as compatible.

## Check the backend

Run these commands from `apps/plume/mobile/backend`:

```powershell
dart analyze
dart test
```
