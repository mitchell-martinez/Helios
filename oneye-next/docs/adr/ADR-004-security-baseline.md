# ADR-004: OWASP-Aligned Backend Baseline

## Status

Accepted

## Decision

The server must start with secure defaults: CSP headers, CSRF protection, rate limiting, strict cookies, and schema validation at ingress.

## Consequences

- Security controls are not optional per-route add-ons.
- Some developer workflows require CSRF token retrieval and validated payloads.
- Additional controls (authz, audit retention, SAST/DAST gates) are mandatory in next iterations.
