# helios-next (Iteration 1 Foundation)

This folder contains the first implementation iteration for migrating helios into a modular React + Node web-based operating system.

## Included in Iteration 1

- Monorepo scaffold with npm workspaces and turbo.
- OWASP-oriented Fastify server baseline.
- Component-driven React shell baseline.
- Plugin manifest contract and SDK.
- Centralized design-token theme system.
- ADR and architecture documentation.

## Iteration 2 Additions

- Runtime plugin discovery from `plugins/**/manifest.json`.
- Capability-aware app launcher metadata (`canLaunch`, `missingCapabilities`).
- Route guards for privileged actions with role-driven capability mapping.

## Iteration 3 Additions

- Real session-backed auth routes: `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`.
- Persistent platform state (`users`, `sessions`, `theme`, `auditLogs`) in `PLATFORM_STATE_FILE`.
- Centralized theme API (`GET/PUT /api/theme/active`) with capability guards.

## Iteration 4 Additions

- Secure per-user VFS API slice:
   - `GET /api/files`
   - `GET /api/files/content`
   - `PUT /api/files/content`
   - `POST /api/files/folder`
   - `DELETE /api/files`
- Path traversal protection and per-user storage isolation under `USER_DATA_ROOT`.
- Functional Files app window in the shell with list/open/edit/save/create/delete workflow.

## Iteration 5 Additions

- Secure terminal runtime upgrades:
   - Bash-like built-ins, chaining, pipes, and variable expansion.
   - Real-time terminal output streaming via SSE with polling fallback.
   - Optional PTY adapter scaffold (disabled by default unless explicitly enabled in hardened runtime).
- Application Center workflow:
   - Per-user install/remove actions via `/api/app-center/apps` APIs.
   - Launcher now reflects installed apps for each account.
   - Control Center includes app management UI for install/remove operations.
- Plugin SDK improvements:
   - Template generator utility for bootstrapping new Helios app manifests and starter source files.

## Iteration 6 Additions

- VFS-backed Text Editor upgrade:
   - Editor now reads and writes real per-user VFS files through `/api/files` APIs.
   - Integrated file/folder creation, save state tracking, and safe delete workflow.
   - Files app can hand off a selected file directly into the Editor app.
- New Image Editor app (media category):
   - Open local images into a canvas.
   - Draw freehand annotations with brush size and color controls.
   - Undo/reset edits and export edited output as PNG.

## Iteration 7 Additions

- Binary file API support in the secure VFS slice:
   - `GET /api/files/blob`
   - `PUT /api/files/blob`
   - Supports base64 payloads for image and other binary data while preserving per-user sandbox isolation.
- Files and Image Editor integration:
   - Files app now detects image files and can open them directly in Image Editor.
   - Image Editor can load sandbox images and save modified canvas output back into per-user storage.

## Iteration 8 Additions

- Linux-like file operation APIs in the secure VFS slice:
   - `POST /api/files/copy`
   - `POST /api/files/move`
   - `POST /api/files/touch`
   - All operations stay inside per-user sandbox boundaries and retain existing capability guards.
- Files app operation workflow improvements:
   - Added touch, rename, copy, and move actions from the file panel.
   - Added prompt-driven destination control for copy/move paths.
   - Preserved image-aware behavior so binary files continue to route to Image Editor.

## Iteration 9 Additions

- Files workflow expanded for directory operations:
   - Copy, move, rename, and delete actions now apply to both files and folders from the list.
   - Integration coverage now verifies directory copy/move behavior in addition to file operations.
- Keyboard-first productivity in Files panel:
   - `Ctrl/Cmd+S`: save current text file.
   - `Ctrl/Cmd+Shift+T`: touch a file path.
   - `F2`: rename selected file.
   - `Ctrl/Cmd+Shift+C`: copy selected file.
   - `Ctrl/Cmd+Shift+M`: move selected file.
   - `Delete`: remove selected file.

### Default Dev Credentials

- `owner` / `owner123!`
- `admin` / `admin123!`
- `member` / `member123!`
- `viewer` / `viewer123!`

## Quick Start

1. Install Node.js 22+.
2. From this folder, run:
   - `npm install`
   - `npm run dev`
3. Open:
   - Web shell: http://localhost:5173
   - API: http://localhost:4000/health

## Iteration Boundary

This is still iterative migration infrastructure. Legacy feature parity and full app migrations remain deferred to later iterations.
