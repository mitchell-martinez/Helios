# oneye-next (Iteration 1 Foundation)

This folder contains the first implementation iteration for migrating oneye into a modular React + Node web-based operating system.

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
