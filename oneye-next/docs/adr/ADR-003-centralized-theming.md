# ADR-003: Centralized Token-Driven Theming

## Status

Accepted

## Decision

Theme customization is controlled by a single design-token schema and applied through a shared ThemeProvider that writes CSS variables.

## Consequences

- Consistent look and feel across all apps.
- Tenant-level theming becomes a data problem rather than per-app styling forks.
- Requires governance to prevent raw color/token bypass in feature code.
