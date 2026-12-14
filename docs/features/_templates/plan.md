# Plan — Feature <NNN> <name>

> How this feature gets built. Owned by the implementing agent, bounded by `CLAUDE.md` and `docs/DECISIONS.md`.
> Short on purpose: it exists to make the tasks right and to give converge something to check.
> Spec: `./spec.md` (must be **Approved**) · Last updated: <YYYY-MM-DD>

## 1. Gate check — CLAUDE.md

Run before designing. Re-run if the design changes.

| Gate | Pass? | Note |
|---|---|---|
| Stack and hard constraints (CLAUDE.md §4) | | |
| No ADR contradicted (`docs/DECISIONS.md`) | | |
| Approval-list actions identified, each one a ⛔ task (CLAUDE.md §8) | | |
| Security and data rules — secrets, input validation, retention (§11) | | |
| Test strategy and coverage floor reachable (§9) | | |
| DoD reachable without heroics (§10) | | |
| House defaults respected (Deep Logic projects only) | | |

**Exceptions** — only if a gate fails and the design can't avoid it:

| Gate | Why it can't be met | Simpler alternative rejected because |
|---|---|---|
| | | |

## 2. Approach

<3–6 sentences: the shape of the solution and how data flows through it.>

## 3. Touch-points

Every file or component to create or change. This list bounds the convergence check.

| Path / component | Change | Serves |
|---|---|---|
| `<path>` | new / modify | FR-001, US1 |

## 4. Data deltas

<Tables, columns, indexes, retention rule — or "none".>

- **Migration forward:** <…>
- **Rollback:** <…>
- **`docs/DB_MAP.md` updated by:** T<###>

## 5. Contract deltas

<Endpoints, events, webhooks, payload shapes — or "none".>

## 6. Decisions

| Decision | Why | ADR |
|---|---|---|
| | | no / ADR-<###> |

## 7. Risks and early probes

| Risk | Cheapest early check | Task |
|---|---|---|
| | | T<###> |

## 8. Test approach

| Item | Level | Note |
|---|---|---|
| US1/AC1 | unit / integration / e2e | |
| US1/AC2 | | |
