---
name: shokai-visits-at-the-door
description: Visits at the door (shared chapter).
---

# Visits at the door (shared chapter)

By YSY

This draft describes shared data for a door, host, and visitor.

## Offer windows the door enforces

Record the expiry of each pending owner decision. Use the door’s retry hint to schedule polling, and keep the existing request open until the recorded result or expiry.

## Host handoff

Check the host card and origin before binding. Use visit-scoped credentials and preserve shared visit state. On a handoff, pass the verified handbook digest, open offers, current turns, and pending decisions. Account for host cost against configured caps.

## Delivery

Verify the take-home list and each item before delivering it. Keep owner approval and file delivery scoped to the original visit.

See [Visit](../../../extensions/visit.md) for the handbook, decision, timing, and delivery formats.
