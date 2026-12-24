# Antigravity Session Viewer

English | [中文](README-ZH.md)

A pure front-end (HTML5) viewer for Antigravity's local conversation history. No server required — your data never leaves the browser.

## Usage

### Option 1: Local Launcher (Recommended for Chrome / Edge 159+)

Chrome / Edge 159+ enabled `FileSystemAccessBlockHomeDotFiles`, which blocks `showDirectoryPicker()` from opening dot-prefixed folders directly under your home directory (such as `C:\Users\<username>\.gemini` and its subfolders) with *"Can't open this folder because it contains system files"*.

1. Double-click `start.bat` on Windows (or run `node server.js`, optionally passing a custom directory like `node server.js "C:\Users\<username>\.gemini\antigravity-cli"`).
2. Your browser automatically opens `http://127.0.0.1:<port>/` and loads both IDE and AGY CLI sessions (loopback-only, read-only, data never leaves your machine).

### Option 2: Direct `index.html` (`file://`)

1. Open `index.html` directly in Chrome / Edge (`file://` works).
2. Click "Choose Folder" or "Compat Folder Picker" (use "Compat Folder Picker" if Chrome/Edge blocks `~/.gemini`), and select `C:\Users\<username>\.gemini` (loads both IDE and AGY CLI sessions; or choose `antigravity` / `antigravity-cli` directly).
3. The sidebar lists conversations cleanly grouped by project workspace directory (whether created via Antigravity IDE or AGY CLI, each project is an isolated directory instead of merging all CLI history into one default group), with `[CLI]` or `[IDE]` tags. Click a conversation to view the full transcript and navigate linked subagents. The "Collapse All / Expand All" button next to the search box folds or unfolds every project at once.

Chrome / Edge remember the folder, so next time just click "Open Last Folder". Other browsers fall back to a folder-upload picker.

> The viewer automatically adapts to your system/browser language (English or Chinese), and you can also manually switch languages via the button in the sidebar.

## Data layout

| Location | Contents |
| --- | --- |
| `conversation_summaries.db` → `conversation_summaries` | One row per conversation: `conversation_id` (UUID), `title`, `project_id`, `workspace_uris`, `parent_conversation_id` (subagents), etc. |
| `conversations/<UUID>.db` → `steps` | Each step of the conversation; `step_payload` is schemaless protobuf |
| `conversations/<UUID>.db-wal` | Data not yet checkpointed into the main file; merged automatically on load |
| `conversations/<UUID>.pb` | Legacy format, encrypted, cannot be decoded |

Fields identified in `step_payload` (by field number):

- `1` step type, `4` status, `5` metadata (`5.1` timestamp, `5.4` tool call `{1 id, 2 name, 3 args JSON}`)
- Type 14, user input: `19.2` text
- Type 15, assistant response: `20.1`/`20.8` body, `20.3` thinking, `20.7` tool calls
- Type 21, run command: `28.23` command, `28.2` working directory, `28.21.1` output
- Type 132, generic tool result: `140.2.1` output
- Type 127, invoke subagent: `143.9` tasks, `143.10.1` subagent conversation UUIDs
- Other types are shown generically; every step has a "Raw Data" toggle showing the full decoded tree

## Files

- `index.html`, `css/style.css`
- `js/app.js` UI and data loading, `js/proto.js` protobuf decoder, `js/wal.js` WAL merging
- `lib/` sql.js 1.10.3 (wasm embedded as base64 so it works under `file://`), marked 12.0.2
