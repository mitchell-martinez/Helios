# ADR-001: Monorepo Package Boundaries

## Status

Accepted

## Decision

Use an npm workspaces + turbo monorepo with strict separation between runtime apps (`apps/*`) and reusable platform packages (`packages/*`).

## Consequences

- Shared contracts and UI primitives are versioned and reusable.
- App teams can work independently with stable interfaces.
- Requires workspace tooling discipline and CI enforcement.
