# System architecture

Version 0.2, updated on 29 November 2026 after phases 1 and 2 were built and the A3 Workbench prototype was published. Version 0.1 was agreed with the product owner on 27 November 2026. The full design, with the reasoning behind each choice, is in [A3 Coach App: System Architecture v0.2](https://claude.ai/artifact/XSZj8WzCkwsijUGeY7SbPL). The decisions are recorded in [0002](decisions/0002-system-architecture.md), [0003](decisions/0003-manual-editing-and-imports.md) and [0004](decisions/0004-adopt-workbench-design.md).

A person describes a problem in plain language. A guided AI coach turns it into a problem-solving A3 on a live dashboard. The coach proposes text and numbers, and the person accepts or edits every one before it becomes part of the A3.

The diagrams describe the agreed target. Solid boxes and lines are built; dashed ones are planned, with the phase that adds them. The [README](../README.md) lists what runs today and the [delivery plan](delivery.md) assigns each remaining capability to a phase.

## What changed in v0.2

| Change | Where it shows |
| --- | --- |
| Phases 1 and 2 are built: invite sign-in, My A3s, every section editable, version history, charts, CSV and Excel import | Diagram 1 marks built and planned parts; the stack table gives versions |
| Uploaded files are read in memory and not kept until Blob Storage in phase 6 ([0003](decisions/0003-manual-editing-and-imports.md)) | Diagrams 1 and 5 |
| The A3 Workbench prototype runs on GitHub Pages, separate from the app | Diagrams 1 and 4 |
| The app adopts three things from the Workbench: section 8 Insights, the poster PDF and the NHS.UK-based look ([0004](decisions/0004-adopt-workbench-design.md), proposed) | Diagrams 1, 3 and 5; section 6 |
| Security and privacy work: headers, rate limits, `__Host-` session cookie, Excel size check, Privacy page and data rights command | [Security](security.md) and [compliance](compliance/) guides |

## 1. System context

The browser talks only to the app server. Today the server checks every request, saves each change as a new version of the A3, and reads uploads in memory without keeping the file. It is the only part that talks to the database, and later to file storage, Microsoft sign-in and Claude. The A3 Workbench is separate: a static page on GitHub Pages that keeps A3s in the viewer's browser and talks to no server. Moving to Azure changes the services on the right, not the app.

```mermaid
flowchart LR
    person([Person writing an A3])

    subgraph browser[Browser]
        chat[Coach chat, left pane<br/>phase 3]
        dash[Live A3 and section editors<br/>charts drawn as SVG]
    end

    subgraph server["App server · Next.js in Docker"]
        checks[Request checks<br/>headers, rate limits, sessions]
        a3[A3 data and versions<br/>Zod schema checks]
        uploads[Upload reader<br/>CSV and Excel, in memory]
        coach[Coach workflow<br/>phase 3]
        pdf[A3 sheet and poster PDF<br/>phase 4]
        ai[AI connector<br/>phase 3]
        kb[(A3 knowledge base<br/>questions, rubric, mistakes)]
    end

    subgraph services[Outside services]
        auth[Sign-in<br/>email invite now<br/>Entra ID in phase 6]
        db[(PostgreSQL 17<br/>A3 versions, sessions)]
        files[(File storage<br/>Blob in phase 6)]
        claude[Claude Opus 5.5<br/>Anthropic API, then<br/>Microsoft Foundry]
    end

    subgraph pages[GitHub Pages]
        wb[A3 Workbench prototype<br/>one HTML page, browser storage]
    end

    person --> dash
    person -.-> chat
    person --> wb
    browser <-->|HTTPS| checks
    checks --> a3
    checks --> uploads
    uploads --> a3
    a3 --> db
    checks --> auth
    kb -.-> coach
    coach -.-> a3
    coach -.-> ai
    ai -.-> claude
    pdf -.-> dash
    uploads -.-> files

    classDef planned stroke-dasharray: 5 5
    class chat,coach,pdf,ai,files,claude planned
```

## 2. One coach turn

Each chat message runs one guided step. The app's code picks the section and the question; Claude only writes within that step and must answer in a fixed JSON shape. Nothing reaches the A3 until the person accepts it.

```mermaid
sequenceDiagram
    actor P as Person
    participant UI as Browser
    participant S as App server
    participant DB as PostgreSQL
    participant C as Claude (via AI connector)

    P->>UI: Types an answer
    UI->>S: Send message
    S->>DB: Load current A3, section state, recent chat
    S->>C: Fixed prompt (cached knowledge base) + A3 JSON + section + chat
    C-->>S: JSON: reply, proposed field updates, next question, flags
    S->>S: Validate against the A3 schema<br/>Reject numbers with no source quote
    S->>DB: Save chat turn and pending drafts
    S-->>UI: Stream reply, show drafts in A3 boxes
    P->>UI: Accept, edit or reject each draft
    UI->>S: Decision
    S->>DB: Save a new A3 version
    S-->>UI: Charts redraw from the new version
```

## 3. Coaching flow across the A3

The coach moves through the eight sections in A3 order, ending with Insights, which the Workbench added after Follow-up. Each section has a soft gate: it is marked done once its core questions are answered, but the person can move on or go back at any time.

```mermaid
flowchart TD
    intake[Intake: background and current state<br/>in the person's own words] --> synth[Synthesize: draft Background<br/>and Current condition, list gaps]
    synth --> bg[Background]
    bg --> cc[Current condition]
    cc --> goal[Goal]
    goal --> rca[Root cause analysis]
    rca --> cm[Countermeasures]
    cm --> plan[Implementation plan]
    plan --> fu[Follow-up]
    fu --> ins[Insights<br/>key insight, surprises,<br/>what to do differently, next step]
    ins --> rev[Whole-A3 review<br/>read in reverse]

    subgraph each[Inside each section]
        core[Core questions] --> probe[Probe questions<br/>where answers are thin]
        probe --> challenge[Challenge questions<br/>when a common mistake is spotted]
        challenge --> rubric[Section rubric check]
    end
```

## 4. Environments and delivery

GitHub runs the app checks (lint, type check, unit tests, database migrations and a production container build) and the foundation checks on pull requests and pushes to `main`. A merge that changes the Workbench republishes it to GitHub Pages. The Test and Azure deployments are planned. Local, Test and Workbench use test or made-up data only.

```mermaid
flowchart LR
    dev[Claude Code<br/>works on a branch] --> pr[Pull request]
    pr --> ci[GitHub Actions<br/>app and foundation checks]
    ci --> review[Product owner<br/>reviews and merges]
    review --> main[(main)]

    main --> local
    main -->|Prototype Pages workflow| pages
    main -.->|phase 5| test
    main -.->|after approval, phase 6| azure

    subgraph local[Local]
        l1[Laptop or Codespaces<br/>Postgres 17 in Docker<br/>Anthropic API dev key from phase 3<br/>test data only]
    end
    subgraph pages[GitHub Pages]
        p1[A3 Workbench prototype<br/>static page with a<br/>Content Security Policy<br/>made-up data only]
    end
    subgraph test[Test]
        t1[Render<br/>same Docker container<br/>managed Postgres<br/>test data only]
    end
    subgraph azure[Azure]
        a1[Azure Container Apps<br/>Azure Database for PostgreSQL<br/>Blob Storage, Key Vault<br/>Entra ID sign-in<br/>Claude on Microsoft Foundry]
    end

    classDef planned stroke-dasharray: 5 5
    class test,azure planned
```

## 5. Stored data

Each A3 is stored as a whole JSON document per version, following the A3 data model (schema version 2, with a reader for version 1). The tables around it hold users, invites, sessions, drafts, chat, uploads and reviews. Users, invites, sessions, A3s and versions are in use today. Drafts, chat, own words and reviews fill from phase 3. Uploads stays empty until phase 6, because files are read in memory and only the mapped numbers are saved in the A3.

```mermaid
erDiagram
    users ||--o{ a3s : owns
    users ||--o{ sessions : "signed in as"
    users |o--o{ invites : "joined with"
    a3s ||--o{ a3_versions : "saved as"
    a3s ||--o{ drafts : "has pending"
    a3s ||--o{ coaching_turns : "has chat"
    a3s ||--o{ raw_inputs : "keeps own words"
    a3s ||--o{ uploads : "has files"
    a3_versions ||--o{ reviews : "scored by"

    users {
        uuid id
        text email
        text name
        text sign_in_provider
    }
    invites {
        uuid id
        text token_hash
        text email
        timestamp expires_at
        timestamp used_at
    }
    sessions {
        uuid id
        text token_hash
        uuid user_id
        timestamp expires_at
    }
    a3s {
        uuid id
        uuid owner_id
        text type
        text title
        text status
        text pdca_stage
        int current_version
    }
    a3_versions {
        uuid a3_id
        int version
        jsonb document
        uuid saved_by
        text change_summary
        text source
    }
    drafts {
        uuid id
        uuid a3_id
        text field_path
        jsonb proposed_value
        text source_quote
        text state
    }
    coaching_turns {
        uuid id
        uuid a3_id
        text section
        text question_id
        text tag
        text speaker
        text body
    }
    raw_inputs {
        uuid id
        uuid a3_id
        text section
        text body
    }
    uploads {
        uuid id
        uuid a3_id
        text file_name
        text storage_key
        jsonb parsed_columns
        text mapped_metric_id
    }
    reviews {
        uuid id
        uuid a3_id
        int version
        jsonb scores
        jsonb flags
    }
```

## 6. Insights and the poster PDF

The Workbench added an eighth section, Insights, and a poster PDF. [0004](decisions/0004-adopt-workbench-design.md) proposes that the app adopts both, with the Workbench's NHS.UK-based look.

- **Insights data.** Adding Insights makes the A3 JSON schema version 2, with an optional `insights` part holding `headline` (the key insight), `surprised`, `differently` and `nextStep`. Version 1 A3s still open, with Insights empty.
- **Calculated results.** Gap closed, trend, tasks done and overdue, and coach checks clear are worked out from the metric, goal, plan and review each time they are shown. They are never stored, so they cannot drift from the sections they come from.
- **Two PDFs.** In phase 4 the server prints two one-page A3 landscape PDFs from the app's own pages in a headless browser: the A3 sheet, and the research-poster layout (title and key insight across the top, the eight sections in three columns). The Workbench makes its poster in the browser with html2canvas and jsPDF; the app does not need those libraries.

```mermaid
flowchart LR
    doc[(A3 version<br/>schema v2)] --> sheet[A3 sheet page]
    doc --> poster[Poster page<br/>title and key insight on top<br/>eight sections in three columns]
    doc --> calc[Insights results<br/>calculated, not stored]
    calc --> sheet
    calc --> poster
    sheet -.->|phase 4| pdf1[A3 sheet PDF]
    poster -.->|phase 4| pdf2[Poster PDF]

    classDef planned stroke-dasharray: 5 5
    class pdf1,pdf2 planned
```

## Technology stack

Versions are those in `package.json` and the workflows on 29 November 2026. The [README](../README.md#versions) keeps the full list.

| Layer | Choice | Status |
| --- | --- | --- |
| App framework | Next.js 16.4.6 with React 19.3.1 and TypeScript 5, on Node.js 22.18 or later | Built |
| Look and components | Tailwind CSS 4.3.5 and the app's own small components. The NHS.UK-based look from the Workbench is adopted in phase 4 ([0004](decisions/0004-adopt-workbench-design.md)). No component library | Built, restyle planned |
| Database access | Prisma 7.10.1 with PostgreSQL 17, through `@prisma/adapter-pg` and `pg` 8.23.1 | Built |
| Validation | Zod 4.6.7, one schema for the A3 data model | Built |
| Sign-in | The app's own one-time invite links and server-side sessions; Microsoft Entra ID added in phase 6 | Built |
| AI | Anthropic TypeScript SDK, with its Foundry client later | Phase 3 |
| Charts | Apache ECharts 6.1.0 drawing SVG, plus custom SVG for fishbone and 5 Whys | Built |
| Spreadsheets | The app's own CSV parser; ExcelJS 4.4.0 with a JSZip 3.10.2 unpacked-size check, see [0003](decisions/0003-manual-editing-and-imports.md) | Built |
| PDF | A headless browser printing the A3 sheet and poster pages | Phase 4 |
| Tests | Vitest 5.1.2 now; screen tests and the sample problems for the coach with phase 3 | Unit tests built |
| Workbench prototype | One HTML page with no build step; html2canvas 1.4.1 and jsPDF 4.2.1 from jsDelivr with integrity hashes | Built |
