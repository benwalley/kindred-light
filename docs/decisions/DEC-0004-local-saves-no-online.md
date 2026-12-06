---
id: DEC-0004
title: Local saves only; no accounts or online features
status: Accepted
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/technical/save-system.md, docs/process/development-standards.md, docs/roadmap/backlog.md]
---

# DEC-0004: Local saves only; no accounts or online features

## Context

Pillar P4 promises one world that never ends. The game is single-player and should work offline. Accounts and servers add cost, privacy duties and failure modes.

## Decision

The world is saved locally in IndexedDB with a versioned schema and migrations. The current plan has no accounts, no multiplayer, no cloud sync and no online features.

## Consequences

- Works offline, no backend to run, no personal data held.
- Browser storage eviction is a real risk to P4 (RISK-04). Mitigations: PWA install, persistent storage request, save export/import (EP-033).
- Optional cloud save (EP-034), shareable seeds (EP-026) and asynchronous kindness (EP-045) each need a new decision that supersedes or amends this one.
