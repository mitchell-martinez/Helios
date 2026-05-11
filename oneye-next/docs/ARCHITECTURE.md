# oneye-next Architecture (Iteration 1)

## Goal

Build a functional web-based operating system foundation that is modular, component-driven, secure by default, and extensible for future applications and themes.

## Layer Map

1. `apps/web`: React shell runtime and first-party UX composition.
2. `apps/server`: Node Fastify API and platform services.
3. `packages/contracts`: versioned schemas for app manifests, theme tokens, and security baseline.
4. `packages/plugin-sdk`: app authoring API and event bus primitives.
5. `packages/ui-kit`: centralized design tokens and shared UI primitives.
6. `infra`: local/runtime orchestration.

## Web-OS Runtime Model

- Process model: each launched app creates one or more window instances in shell state.
- Window lifecycle: launch -> focus -> suspend (future) -> resume (future) -> close.
- Messaging: event bus topics with capability-gated publish/subscribe.
- App discovery: backend `/api/apps` registry using validated manifests.

## Extensibility Model

- Every app must ship a manifest validated by `appManifestSchema`.
- Capabilities are explicit and least-privilege.
- Shell integration is declarative (`showInLauncher`, `showInTaskbar`, default window constraints).
- Runtime discovery loads manifests from `plugins/**/manifest.json` so new apps can be added without touching server source.
- Future: trusted vs sandboxed app execution modes.

## Centralized Theme Model

- One token contract (`designTokenSchema`) for all colors, typography, spacing, and motion.
- Global theme values projected into CSS variables by `ThemeProvider`.
- Per-app extension tokens are allowed through `appExtensions` namespace only.
- Runtime theme switching is supported without app reload.

## Security Baseline

- Headers/CSP, CSRF protection, cookie hardening, and rate limiting are bootstrapped in server plugins.
- Validation boundary uses zod schemas at API ingress.
- Security policy constants are versioned in contracts for shared enforcement.
- Capability guards enforce least privilege on sensitive routes and app-launch eligibility.

## Next Iteration Inputs

- Define persistent session/auth flow.
- Implement file-system API with ACL enforcement.
- Add plugin loading and capability checks at runtime.
- Add test harnesses and CI quality gates.
