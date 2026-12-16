---
title: "Feature: <name>"
status: draft
owner: <who>
last_updated: YYYY-MM-DD
epic: EP-nnn        # or phase step, e.g. PH6.3
decisions: []
---

# Feature: <name>

## Player experience

What the player sees, does and feels, in two to five sentences. Write it before anything technical.

## Pillar check

| Pillar | Serves? | How |
|---|---|---|
| P1 One gesture, endless depth | yes / no / neutral | Must not add a control. |
| P2 The flock is the character | | |
| P3 Kindness compounds, taking is quick | | |
| P4 One world that never ends | | Save impact? |
| P5 Beautiful to touch | | Performance impact? |

Refusals check: confirm none of NO-01 to NO-10 is touched.

## Rules

| ID | Rule |
|---|---|
| XXX-nn | |

Use the prefix of the system doc this belongs to, continuing its numbering.

## Numbers

New tuning keys with starting values (go in `config/tuning.ts` and [tuning-reference.md](../design/tuning-reference.md)).

## Technical notes

Sim changes, new commands or events, content data, render passes, save schema changes.

## World scale

How it behaves in a world played for months ([DEC-0079](../decisions/DEC-0079-built-for-a-huge-world.md), WS-08): what it costs per step near you, off screen and far away; which simulation levels it has and how it changes level without a pop; what it stores after months; how it finds things by place.

## Testing

- Unit tests (by rule ID):
- Playtest question that tells us it works:
- Budget check:

## Out of scope

What this feature deliberately does not do.

## Open questions

-
