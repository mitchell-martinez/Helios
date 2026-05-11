# ADR-002: Plugin Contract via Versioned Manifest Schema

## Status

Accepted

## Decision

All applications integrate through a versioned manifest (`schemaVersion: 1.0.0`) validated with zod at load time.

## Consequences

- New apps are discoverable and shell-integrated without hardcoded routes.
- Capability declarations enable least-privilege authorization.
- Breaking schema changes require explicit version bump and migration policy.
