# 0004 · Adopt the Workbench's Insights section, poster PDF and look in the app

Status: proposed on 29 November 2026, awaiting the product owner's review. Extends [0002](0002-system-architecture.md) and [0003](0003-manual-editing-and-imports.md). Recorded in [architecture v0.2](../architecture.md).

## Context

The [A3 Workbench prototype](../../prototype/a3-workbench) was published on GitHub Pages on 27 November 2026 to collect feedback before the app is hosted. Since then it has gained three things the app does not have:

- **Section 8, Insights,** after Follow-up: the key insight, what surprised you, what you would do differently and the next step, with calculated results (how much of the gap closed, the trend, tasks done and overdue, coach checks clear).
- **A poster PDF:** a research-poster layout filling one A3 landscape page, with the title and key insight across the top and the eight sections in three columns.
- **A look based on the NHS.UK design system:** a ruled, paper-style A3, large readable type and no NHS logos.

The product owner asked for the app's designs and diagrams to reflect these updates.

## Decision

| Topic | Decision |
| --- | --- |
| Insights | The app adds Insights as section 8 in phase 4. The A3 JSON moves to schema version 2 with an optional `insights` part (`headline`, `surprised`, `differently`, `nextStep`). Version 1 A3s still open, with Insights empty. |
| Calculated results | Gap closed, trend, tasks done and overdue, and coach checks clear are calculated from the other sections whenever they are shown, and never stored. |
| Coach | The coaching flow ends with Insights before the whole-A3 review. Coaching questions for Insights are added to the knowledge base before the coach covers that section. |
| PDF export | Phase 4 prints two one-page A3 landscape PDFs from the app's own pages in a headless browser: the A3 sheet and the poster. The app does not use html2canvas or jsPDF. |
| Look | The app moves to the Workbench's NHS.UK-based look in phase 4, using Tailwind CSS and its own components. No NHS logos or NHS identity are used. |
| Workbench | Stays a separate feedback prototype on GitHub Pages and shares no code with the app. |

## Consequences

- The schema change needs a migration path that reads version 1 documents and saves them as version 2 on the next edit. Restoring an old version follows the same path.
- Phase 4 grows: Insights, the restyle and a second PDF layout join the rubric checks. Splitting it into two pull requests keeps each one reviewable.
- The Insights results depend on the metric, goal and plan being filled in. They show "not enough data yet" instead of a number when they are not.
- If the product owner prefers to keep the app's current look or the single A3 sheet PDF, those rows are dropped and the rest still stands.
