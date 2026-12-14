# Feature <NNN> — <name>

> What and why. Approved by the product owner; the *how* lives in `./plan.md`.
> Rules: `docs/features/README.md` §1–§2. Changes after approval go in Amendments.

| | |
|---|---|
| **Status** | Draft / Clarified / Approved / In progress / Converged / Done / Superseded |
| **Size** | M / L — <one line: why this size> |
| **Owner** | <who approves this spec> |
| **Created** | <YYYY-MM-DD> |
| **Input** | "<the owner's original request, verbatim>" |

## Why

<2–4 sentences. What is broken or missing today, for whom, and what changes when this ships.
An outcome, not a screen.>

## Non-goals

- <explicitly not part of this feature>
- <…>

## User stories

### US1 — <title> (P1) 🎯 MVP

<The journey in plain language.>

**Why P1:** <the value; why this comes first>
**Independent test:** <how to verify this story alone delivers value>

**Acceptance**
- **US1/AC1** — Given <state>, when <action>, then <outcome>.
- **US1/AC2** — Given <state>, when <action>, then <outcome>.

### US2 — <title> (P2)

<The journey.>

**Why P2:** <…>
**Independent test:** <…>

**Acceptance**
- **US2/AC1** — Given <state>, when <action>, then <outcome>.

<!-- Add stories as needed. Each one independently testable and shippable. -->

## Edge cases

- <empty / error / boundary / concurrency / permission-denied> → <expected behaviour>

## Functional requirements

- **FR-001** — The system MUST <capability>. *(US1)*
- **FR-002** — The system MUST <capability>. *(US1, US2)*
- **FR-003** — The system MUST <capability> [NEEDS CLARIFICATION: <question>]

<!-- Outcomes only — no frameworks, tables or components. Max 3 NEEDS CLARIFICATION markers in the whole spec; zero after clarify. -->

## Key entities

<Only if the feature touches data: what each thing represents and how they relate. No table or column names.
Or: "No data changes.">

## Data & compliance

| | |
|---|---|
| Personal data added / changed | <categories — or "none"> |
| Retention | <rule — or "inherits <entity> rule"> |
| Audit trail | <what must be traceable — or "not required"> |
| Fiscal / e-Factura impact | <or "none"> |

## Success criteria

- **SC-001** `[build]` — <measurable, technology-agnostic, checkable at converge time>
- **SC-002** `[outcome]` — <measurable only after launch> — check on <YYYY-MM-DD>

## Assumptions

Defaults chosen instead of asking. Each one is something to validate, not a fact.

| Date | Assumption | Would change if |
|---|---|---|
| | | |

## Clarifications

### Session <YYYY-MM-DD>
- Q: <question> → A: <answer>

## Amendments

| Date | Change | Why | Approved by |
|---|---|---|---|
| | | | |
