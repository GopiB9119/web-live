# Resume Job Agent System Architecture And Data Model

## Design Principle

Do not let one agent search, judge, draft, fill, and submit in a single pass.

The architecture should separate deterministic policy, structured memory, and browser execution so the system works step by step and can resume safely.

## Current Repo Role

This repo already contains the browser execution foundation:

- `playwright-edge-mcp.js`: local Playwright Edge MCP launcher with owner lock, profile control, and network policy support
- `scripts/mcp-init-page.js`: stabilizes tabs and page focus
- `scripts/set-mcp-owner.js`: controls active MCP owner

This runtime should remain the browser operator layer.

The new job agent should be built above it as a separate decision and workflow layer.

## Target Architecture

```mermaid
flowchart TD
    A[Resume PDF\nVamsi_banoth_resume.pdf] --> B[Profile Extractor]
    B --> C[(Local Store)]
  M[Email Ingestion Layer\nLater phase] --> E[Job Normalizer]
    D[Trusted Source Adapters] --> E[Job Normalizer]
    E --> F[Trust Engine]
    C --> G[Match Engine]
    F --> H[Review Queue]
    G --> H
    H --> I[Application Planner]
    I --> J[Workflow Orchestrator]
    J --> K[Playwright Edge MCP Runtime]
    K --> L[Evidence And Audit Log]
    L --> H
```

## Component Responsibilities

### 1. Profile Extractor

Purpose:
- Read the resume PDF.
- Extract structured facts.
- Attach provenance so each field can be traced to the source resume.

Constraints:
- No enrichment.
- No hallucinated missing fields.
- Preserve original resume for upload.

### 2. Local Store

Purpose:
- Persist structured profile data, job records, trust decisions, checkpoints, and audit logs.

Recommended MVP storage:
- SQLite for relational entities
- JSON files for policy configuration
- File-system directory for evidence artifacts such as screenshots

### 3. Trusted Source Adapters

Purpose:
- Fetch jobs only from approved sources.
- Capture source metadata needed for policy evaluation.

Examples of source types:
- Official company careers pages
- Approved ATS providers tied to official employers
- Explicitly allowlisted job boards

### 3A. Email Ingestion Layer

Purpose:
- Ingest job-related emails and link them to job or application records.

Status:
- Not part of MVP execution scope.
- Required in a later implementation phase.

Responsibilities:
- Read inbound job-related messages from approved mail access.
- Classify messages such as recruiter outreach, application confirmation, interview update, rejection, and suspicious mail.
- Extract links and run the same domain and trust checks used for browser-discovered jobs.
- Associate email events with existing job applications when possible.

Important rule:
- Email-originated links are never trusted automatically. They must pass the same trust pipeline as any other source.

### 4. Job Normalizer

Purpose:
- Convert source-specific pages or feeds into a common job schema.

Outputs:
- Normalized title
- Company
- URL
- Domain
- Description
- Location
- Posted date if available
- Apply flow type

### 5. Trust Engine

Purpose:
- Run deterministic anti-scam, anti-spam, and anti-fraud rules.
- Decide `allow`, `review`, or `block` before planning an application.

Important property:
- This engine must execute before LLM drafting or browser automation.

### 6. Match Engine

Purpose:
- Score each job against the candidate profile extracted from the resume.

Inputs:
- Skills
- Experience titles and dates
- Technologies used
- Domain experience present in the resume

Outputs:
- Numeric score
- Factor breakdown
- Explanation

### 7. Review Queue

Purpose:
- Give the user a shortlist with trust status, fit score, and missing-information warnings.

Required user actions:
- Approve
- Reject
- Defer

### 8. Application Planner

Purpose:
- Prepare structured answers and determine which application fields can be completed from the resume.
- Mark all unsupported fields as `manual input required`.

### 9. Workflow Orchestrator

Purpose:
- Manage state transitions for each job application.
- Ensure the system works one step at a time.
- Persist checkpoints to survive chat and process interruptions.

### 10. Playwright Edge MCP Runtime

Purpose:
- Execute browser automation locally.
- Reuse the existing repo's owner locking, persistent profile, and blocked-origin protections.

### 11. Evidence And Audit Log

Purpose:
- Record what was decided, why it was decided, and what the browser did.

## State Machine

Each job should move through explicit states.

```mermaid
stateDiagram-v2
    [*] --> discovered
    discovered --> normalized
    normalized --> trust_checked
    trust_checked --> blocked
    trust_checked --> review_required
    trust_checked --> scored
    review_required --> scored
    scored --> shortlisted
    shortlisted --> draft_prepared
    draft_prepared --> approved_for_fill
    approved_for_fill --> browser_filling
    browser_filling --> ready_to_submit
    ready_to_submit --> submitted
    ready_to_submit --> paused
    paused --> browser_filling
    submitted --> [*]
    blocked --> [*]
```

Key rule:
- `submitted` can only be reached after explicit user approval.

## Recommended Implementation Layout For This Repo

Keep the existing runtime files in place and add a thin application layer alongside them.

Suggested structure:

```text
docs/
  mvp-requirements.md
  system-architecture.md
  build-roadmap.md
  trust-policy.md
src/
  profile/
    extract-resume.js
    profile-schema.js
  sources/
    source-registry.js
    adapters/
  jobs/
    normalize-job.js
    score-job.js
  trust/
    evaluate-job.js
    rules/
  planner/
    build-application-plan.js
  workflow/
    state-machine.js
    checkpoint-store.js
  storage/
    db.js
    repositories/
  evidence/
    evidence-store.js
  cli/
    index.js
policy/
  trusted-sources.json
  blocked-patterns.json
data/
  app.db
  artifacts/
```

This keeps the current MCP runtime untouched while isolating the new agent logic into dedicated modules.

## Data Model

## Candidate Profile Seed Example

This seed object is derived from the resume only.

```json
{
  "full_name": "MR. VAMSI BANOTH",
  "location": "Hyderabad, Telangana, India",
  "email": "vamsib298@gmail.com",
  "phone": "+91-9390693988",
  "summary": "Software Engineer with 2 years of experience in full-stack development (frontend & backend). Skilled in designing, developing, and maintaining modern web and mobile applications with a strong foundation in Java, Spring Boot, Python, React, Angular, Kotlin, and Flutter. Adept in building scalable systems, integrating AI-powered features, and collaborating in agile teams.",
  "experience_years_claimed": 2,
  "skills": {
    "languages_frameworks": [
      "Java",
      "Spring Boot",
      "Python",
      "React (TypeScript)",
      "Angular",
      "Kotlin (Jetpack Compose)",
      "Flutter"
    ],
    "cloud_apis": ["Azure", "REST APIs"],
    "core_concepts": [
      "Object-Oriented Programming (OOP)",
      "Data Structures & Algorithms"
    ],
    "collaboration_leadership": ["GitHub", "Team Building", "Mentoring"],
    "tools": ["IntelliJ IDEA", "Eclipse", "VS Code", "Android Studio"]
  },
  "education": [
    {
      "degree": "B.Tech in Information Technology (IT)",
      "institution": "Malla Reddy Institute of Engineering and Technology",
      "location": "Hyderabad, India",
      "year": "2023"
    }
  ],
  "experience": [
    {
      "title": "Co-Founder & CEO",
      "company": "DutyPe",
      "date_range": "2025 - Present"
    },
    {
      "title": "Software Engineer (Founding Engineer)",
      "company": "TheAdsutra",
      "date_range": "May 2025 - Present"
    },
    {
      "title": "Software Engineer",
      "company": "Aignit",
      "date_range": "Sept 2024 - May 2025"
    },
    {
      "title": "Software Developer",
      "company": "NearBuzz",
      "date_range": "Dec 2023 - Sept 2024"
    }
  ]
}
```

## Core Tables

### `candidate_profile`

Stores one canonical candidate profile seeded from the resume.

Key fields:
- `id`
- `resume_file_path`
- `full_name`
- `location`
- `email`
- `phone`
- `summary`
- `experience_years_claimed`
- `created_at`
- `updated_at`

### `candidate_skill`

Stores normalized skills and categories.

Key fields:
- `id`
- `candidate_profile_id`
- `category`
- `skill_name`
- `source_text`

### `candidate_experience`

Stores each role from the resume.

Key fields:
- `id`
- `candidate_profile_id`
- `title`
- `company`
- `start_text`
- `end_text`
- `description_raw`

### `candidate_education`

Key fields:
- `id`
- `candidate_profile_id`
- `degree`
- `institution`
- `location`
- `graduation_year`

### `job_source`

Tracks source-level trust metadata.

Key fields:
- `id`
- `source_name`
- `source_type`
- `root_domain`
- `is_allowlisted`
- `requires_manual_review`

### `job_posting`

Stores normalized jobs.

Key fields:
- `id`
- `job_source_id`
- `external_job_id`
- `title`
- `company_name`
- `source_url`
- `source_domain`
- `location_text`
- `employment_type`
- `description_text`
- `posted_at_text`
- `apply_flow_type`
- `status`

### `job_risk_assessment`

Stores deterministic trust evaluation results.

Key fields:
- `id`
- `job_posting_id`
- `decision`
- `risk_score`
- `triggered_rules_json`
- `review_notes`
- `evaluated_at`

### `job_match_score`

Stores fit analysis against the resume.

Key fields:
- `id`
- `job_posting_id`
- `candidate_profile_id`
- `overall_score`
- `skill_overlap_score`
- `role_alignment_score`
- `seniority_score`
- `domain_relevance_score`
- `explanation_text`
- `computed_at`

### `application_plan`

Stores how the job can be applied to.

Key fields:
- `id`
- `job_posting_id`
- `candidate_profile_id`
- `resume_file_path`
- `supported_answers_json`
- `manual_questions_json`
- `status`

### `application_action`

Stores the browser execution plan.

Key fields:
- `id`
- `application_plan_id`
- `step_order`
- `action_type`
- `target_selector`
- `expected_verification`
- `status`

### `workflow_checkpoint`

Stores resumable state for a job.

Key fields:
- `id`
- `job_posting_id`
- `state`
- `last_completed_step`
- `current_url`
- `checkpoint_json`
- `updated_at`

### `evidence_artifact`

Stores screenshots and logs for traceability.

Key fields:
- `id`
- `job_posting_id`
- `artifact_type`
- `file_path`
- `metadata_json`
- `created_at`

## Separation Of Concerns

The key separation is:

1. Policy decides if a job is allowed.
2. Matching decides if a job is worth pursuing.
3. Planning decides what can be answered from the resume.
4. Workflow decides what step happens next.
5. Browser execution only performs approved steps.

This prevents one long LLM prompt from controlling the entire pipeline.

## Minimal Technology Choices For MVP

To stay aligned with the current repo:

- Runtime: Node.js
- Browser automation: existing Playwright Edge MCP runtime
- Data store: SQLite
- Policy store: JSON files in-repo
- UI: start with CLI or simple local review screen

## Architecture Rules

1. No application can reach browser execution before trust evaluation completes.
2. No browser flow can reach submission without explicit user approval.
3. No answer may be generated if the needed fact is absent from the resume.
4. Every high-impact action must produce evidence.
5. Every workflow transition must be checkpointed.
6. Email ingestion must plug into the same normalization, trust, audit, and approval path rather than bypassing core policy.