# A3 dashboard

Use the **[public A3 Workbench](https://stephjm24.github.io/a3-dashboard/)** to try a problem-solving A3 with synthetic data, or [run the full app locally](#run-locally) to work through an invite-only, versioned A3.

| | GitHub Pages Workbench | Full Next.js app |
| --- | --- | --- |
| Access and saving | Opens on Home without sign-in. Edits are saved in the current browser. | Sign in with a one-time invite. Each user’s A3s and saved versions live in PostgreSQL. |
| Editing and review | Edit the seven sections and an eighth Insights section. Switch between Edit, A3 sheet and Poster views. | Edit all seven sections, import metric values from CSV or Excel, then open or restore an earlier version with its charts. |
| Coaching and export | Rule-based coach notes and a downloadable one-page landscape poster PDF. | The coach pane shows its opening prompt. Interactive coaching and PDF export are planned for phases 3 and 4 respectively. |
| Source | [Workbench files and usage](prototype/a3-workbench) | [Application source](src) and [delivery plan](docs/delivery.md) |

Use synthetic test data for local development, the public example and tester sessions.

## GitHub Pages Workbench

The [prototype](prototype/a3-workbench) is a single page for quick feedback from colleagues, styled on the NHS.UK design system. You fill in a form on the left and the A3 builds on the right. Coach notes flag common mistakes, and section 8, Insights, adds the key takeaway to the standard seven. **Download PDF** saves a poster that fills one A3 landscape page. A home page opens first. The prototype is separate from the app and shares no code with it.

![A3 Workbench in edit mode, with the form on the left and the live A3 on the right](docs/images/workbench-edit.png)

<details>
<summary>The home page, the finished A3 and the poster PDF in the prototype</summary>

![A3 Workbench home page, listing the A3s and showing how an A3 reads](docs/images/workbench-home.png)

![A3 Workbench sheet view of the synthetic example](docs/images/workbench-a3.png)

![The poster that Download PDF produces, on one A3 landscape page](docs/images/workbench-poster.png)

</details>

## Full application

The app screenshots below use the synthetic example “Late lab results delay ER discharges”.

### The A3 workspace

The coach sits on the left. The A3 sits on the right, with the Plan sections in the left column and Do, Check and Act in the right. The strip across the top jumps to each section. The coach pane shows its opening prompt, and the full coach arrives in phase 3.

![A3 workspace with the coach pane on the left and the A3 sheet on the right](docs/images/app-workspace.png)

<details>
<summary>The whole A3, with every section and chart</summary>

Each chart is drawn from the saved version of the A3:

- **Background:** a KPI tile
- **Current condition:** a run chart with the gap shaded, and a breakdown with Pareto
- **Goal:** a bullet chart
- **Root cause analysis:** a 5 Whys chain and a fishbone
- **Countermeasures:** an effect against effort matrix
- **Implementation plan:** a Gantt chart
- **Follow-up:** predicted against actual results

![The complete A3 for the synthetic example, all seven sections](docs/images/app-a3-full.png)

</details>

### Editing a section

Each section opens in its own editor. A save becomes the next version, and the button says which version that will be.

![The countermeasures editor, with the root cause link, kind, strength, effect and effort for each option](docs/images/app-editor.png)

### Version history

Every save is kept. Any version can be opened read-only or restored.

![Version history listing each saved version with its change summary](docs/images/app-history.png)

## How it will work

The design below is the agreed target, updated to [architecture v0.2](docs/architecture.md) on 29 November 2026. Phases 1 and 2 are built: sign-in, the A3 workspace, editing, versions and charts. The guided coach, the review checks and PDF export from the app come in the later phases listed in the [delivery plan](docs/delivery.md).

The Workbench prototype has shaped the target design. The app is set to adopt three things from it, proposed in [decision record 0004](docs/decisions/0004-adopt-workbench-design.md): section 8, Insights, after Follow-up; the poster PDF alongside the A3 sheet PDF; and the NHS.UK-based look.

A person describes the problem in their own words. The coach works through the sections in A3 order and proposes text and numbers as drafts in the A3 boxes. Nothing becomes part of the A3 until the person accepts or edits it.

```mermaid
flowchart LR
    person([Person writing an A3])

    subgraph screen[One screen, NHS.UK-based look]
        chat[Coach chat<br/>asks one question at a time]
        sheet[Live A3 dashboard<br/>drafts appear in the boxes]
    end

    subgraph server[App server]
        coach[Coach workflow<br/>section order, questions, rubric]
        a3[A3 versions<br/>schema checks]
        pdf[One-page PDFs<br/>A3 sheet and poster]
    end

    claude[Claude<br/>Anthropic API now<br/>Microsoft Foundry later]
    db[(PostgreSQL)]

    person --> chat
    chat --> coach
    coach <--> claude
    coach -->|proposed drafts| sheet
    person -->|accept, edit or reject| sheet
    sheet --> a3
    a3 --> db
    a3 --> pdf
```

The coach follows the A3 sections in order. Each section has core questions, follow-up questions where answers are thin, and challenge questions when it spots a common mistake. At the end it reviews the whole A3 by reading it in reverse.

```mermaid
flowchart LR
    intake[Intake in plain language] --> bg[1 Background] --> cc[2 Current condition] --> goal[3 Goal] --> rca[4 Root cause] --> cm[5 Countermeasures] --> plan[6 Plan] --> fu[7 Follow-up] --> ins[8 Insights] --> review[Whole-A3 review]
```

The [system architecture](docs/architecture.md) has the full diagrams: system context with what is built and what is planned, a single coach turn, environments including GitHub Pages, stored data, and Insights with the poster PDF.

## Run locally

Use Node.js 22.18 or later, npm and PostgreSQL. With Docker Compose installed, run the following from the repository root. In PowerShell, use `Copy-Item .env.example .env` for the first command. Create the local environment file on first setup only.

```sh
cp -n .env.example .env
docker compose up -d --wait db
npm ci
npm run db:deploy
npm run invite -- tester@example.com
npm run dev
```

Open the invite URL printed by the command and enter your name. It is single-use and expires after 14 days. After signing in, open **My A3s**, enter a problem title and open the new A3. On subsequent starts, bring up the database and run `npm run dev`.

## Find your way around

| To work on | Start here |
| --- | --- |
| Pages, navigation and server actions | [src/app](src/app) |
| The A3 sheet, coach pane and progress strip | [src/components/a3](src/components/a3), with section editors in [editors](src/components/a3/editors) and charts in [charts](src/components/a3/charts). Shared forms and sign-out live in [src/components](src/components). |
| A3 sections, validation, editing, versions, imports, chart options and database access | [src/lib/a3](src/lib/a3). TypeScript unit tests sit beside the code they cover. |
| Sign-in, sessions and invites | [src/lib/auth](src/lib/auth) and the [invite creation script](scripts/create-invite.ts) |
| Database tables and migration history | [prisma/schema.prisma](prisma/schema.prisma) and [prisma/migrations](prisma/migrations) |
| Versioned reference data and synthetic samples | [Data guide](docs/data.md), [contracts](data/schemas) and [fixtures](tests/fixtures) |
| A no-install prototype for colleague feedback | [prototype/a3-workbench](prototype/a3-workbench), a single page that is separate from the app |
| Running checks and submitting a change | [Contributor guide](CONTRIBUTING.md) and [CI workflows](.github/workflows) |

## Versions

Checked on 29 November 2026. Exact versions are pinned in [package.json](package.json) and [package-lock.json](package-lock.json); update this table when they change.

| What | Version |
| --- | --- |
| App (`package.json`) | 0.1.0, not yet released |
| A3 document schema | 1 (version 2 adds Insights, see [0004](docs/decisions/0004-adopt-workbench-design.md)) |
| System architecture | [v0.2](docs/architecture.md), 29 November 2026 |
| Decision records | [0001](docs/decisions/0001-repository-boundaries.md) to [0004](docs/decisions/0004-adopt-workbench-design.md) |
| Build phases | 1 and 2 of 6 built |

**Runtime**

| Component | Version |
| --- | --- |
| Node.js | 22.18 or later (CI and the Docker image use Node 22) |
| PostgreSQL | 17 (`postgres:17-alpine` in Docker Compose and CI) |
| Python, for the foundation checks only | 3.12, with the pins in [scripts/requirements.txt](scripts/requirements.txt) |

**App dependencies**

| Package | Version | Used for |
| --- | --- | --- |
| next | 16.4.6 | App framework, server actions |
| react, react-dom | 19.3.1 | Screens |
| @prisma/client, @prisma/adapter-pg, prisma | 7.10.1 | Database access and migrations |
| pg | 8.23.1 | PostgreSQL driver for Prisma |
| zod | 4.6.7 | A3 schema checks |
| echarts | 6.1.0 | Charts, drawn as SVG |
| exceljs | 4.4.0 | Reading `.xlsx` uploads |
| jszip | 3.10.2 | Size check before an `.xlsx` is unpacked |
| server-only | 0.0.1 | Keeps server code out of the browser bundle |

**Development tools**

| Package | Version |
| --- | --- |
| typescript | 5.9.3 |
| tailwindcss, @tailwindcss/turbopack | 4.3.5 |
| eslint (with eslint-config-next 16.4.6) | 9.39.5 |
| vitest | 5.1.2 |
| tsx | 4.23.15 |
| dotenv | 18.0.10 |
| @types/node | 22.20.7 |
| @types/react, @types/react-dom | 19.3.3, 19.3.0 |
| Overrides for patched transitive packages | effect 3.22.5, uuid 11.1.1 |

**A3 Workbench prototype**

| Library | Version | Loaded from |
| --- | --- | --- |
| html2canvas | 1.4.1 | jsDelivr, with an integrity hash, when a PDF is first downloaded |
| jsPDF | 4.2.1 | jsDelivr, with an integrity hash, when a PDF is first downloaded |

**GitHub Actions** (pinned to commit hashes): checkout v6.0.2, setup-node v7.1.0, configure-pages v6.0.0, upload-pages-artifact v5.0.0, deploy-pages v5.0.1.

## Project guides

- [System architecture](docs/architecture.md) (v0.2) shows how the proposed coach, A3 workspace, storage and the Workbench fit together, marking what is built and what is planned. [Decision records](docs/decisions) preserve the reasoning behind those choices.
- [Delivery plan](docs/delivery.md) lists the six phases, what the product owner reviews and where deployments are planned.
- [Changelog](CHANGELOG.md) records additions awaiting release.
- [Compliance audit](docs/compliance/COMPLIANCE_AUDIT.md) and [action plan](docs/compliance/COMPLIANCE_ACTION_PLAN.md) record the privacy, security, accessibility and licensing checks, with draft [privacy notice](docs/legal/PRIVACY_POLICY.md) and [tester terms](docs/legal/TERMS_OF_USE.md) awaiting approval. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).
