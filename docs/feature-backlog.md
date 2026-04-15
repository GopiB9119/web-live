# Feature Backlog

## Purpose

This backlog turns the planning documents into implementation-ready work.

It is organized as epics with concrete tasks and acceptance criteria so the product can be built in small, testable steps.

This is not a command to build every item now.

Completed foundations can stay in the document for context, but only a small subset should be active at any time.

## Backlog Rules

Use these rules when pulling work:

1. Only work that strengthens the current proof wedge should be active.
2. Breadth is deferred unless it removes a real blocker.
3. UI polish does not outrank trust, truthfulness, or evidence.
4. Deferred-required work is recorded, but not allowed to dominate the current milestone.

## Current Active Wedge

The active wedge is:

For one user with one resume and one trusted ATS family, move from trusted intake to ready-to-submit with verified browser actions and stored evidence.

The highest-value active work is:

1. validate the browser loop on real approved pages
2. improve unsupported-question handling where it blocks truthful completion
3. harden checkpoint resume and failure recovery
4. improve evidence quality for risky browser steps

## Deferred Until Proof

Do not actively expand these until the current wedge is repeatedly validated:

1. multiple new source adapters
2. broad local UI work
3. generic multi-site abstractions
4. deeper submission infrastructure
5. email ingestion workflows

## Epic 1: Resume Truth Layer

Goal:
- Build a deterministic candidate profile from `Vamsi_banoth_resume.pdf`.

Tasks:
1. Read the PDF locally.
2. Normalize raw text.
3. Extract contact details.
4. Extract professional summary.
5. Extract technical skills by category.
6. Extract education.
7. Extract experience entries.
8. Preserve the original resume file path for later upload.
9. Attach provenance snippets to extracted fields.

Acceptance criteria:
1. Output contains only facts visible in the resume.
2. Missing facts remain unknown rather than guessed.
3. The original PDF path is retained in the profile output.

## Epic 2: Local Storage And Checkpoints

Goal:
- Persist profile data, jobs, workflow state, and evidence locally.

Tasks:
1. Add SQLite initialization.
2. Add profile tables.
3. Add job and risk tables.
4. Add match scoring tables.
5. Add application planning tables.
6. Add checkpoint tables.
7. Add evidence artifact storage.

Acceptance criteria:
1. Profile data can be saved and reloaded without loss.
2. An interrupted workflow can resume from the last saved checkpoint.

## Epic 3: Trusted Source Registry

Goal:
- Define where the system is allowed to discover jobs from.

Tasks:
1. Add trusted source policy JSON.
2. Add blocked source pattern JSON.
3. Define approved ATS providers.
4. Define review-only job boards.
5. Add a resolver that classifies URLs into allow, review, or block paths.

Acceptance criteria:
1. Official and approved ATS domains are recognized.
2. Suspicious shorteners and unknown hosts are flagged.

## Epic 4: Job Ingestion And Normalization

Goal:
- Bring jobs from approved sources into one normalized schema.

Tasks:
1. Build a source adapter interface.
2. Implement one or two initial adapters.
3. Normalize title, company, URL, domain, location, description, and apply flow.
4. Store raw source metadata.
5. Deduplicate repeated jobs.

Acceptance criteria:
1. Different source shapes map into one consistent job record.
2. Duplicate jobs do not create repeated application attempts.

## Epic 5: Trust Engine

Goal:
- Stop scams, spam, and fraud before application planning begins.

Tasks:
1. Evaluate source authenticity.
2. Evaluate final domain and redirect chains.
3. Evaluate recruiter and contact legitimacy.
4. Evaluate payment and privacy risks.
5. Evaluate duplicate and spam patterns.
6. Return `allow`, `review`, or `block` with triggered reasons.

Acceptance criteria:
1. Known scam patterns are blocked.
2. Ambiguous jobs are routed to review.
3. Decision reasons are stored and inspectable.

## Epic 6: Match Engine

Goal:
- Rank jobs by fit using only resume-backed data.

Tasks:
1. Score skill overlap.
2. Score technology overlap.
3. Score title and role alignment.
4. Penalize seniority mismatch.
5. Generate explanation text.

Acceptance criteria:
1. Good-fit roles score noticeably better than poor-fit roles.
2. Explanations reference actual resume-backed strengths or gaps.

## Epic 7: Review Queue

Goal:
- Give the user an approval surface before any browser work starts.

Tasks:
1. Display trust status.
2. Display fit score.
3. Display risk reasons.
4. Show missing-information warnings.
5. Support approve, reject, and defer actions.

Acceptance criteria:
1. Only approved jobs proceed to planning.
2. The user can see why a job was flagged or blocked.

## Epic 8: Application Planner

Goal:
- Build a field-by-field plan for one job application.

Tasks:
1. Detect expected fields and upload inputs.
2. Map resume-backed values to supported questions.
3. Mark unsupported fields as `manual input required`.
4. Attach the original resume file path for upload steps.
5. Generate a step list for browser execution.

Acceptance criteria:
1. No unsupported answer is fabricated.
2. Required manual inputs are clearly identified before browser execution begins.

## Epic 9: Workflow Engine

Goal:
- Prevent forgetting, duplication, and skipped steps.

Tasks:
1. Define application states.
2. Define state transitions.
3. Save a checkpoint after each meaningful step.
4. Track action IDs and verification results.
5. Prevent repeated execution of already-completed steps.

Acceptance criteria:
1. Interrupted applications can resume safely.
2. The agent does not silently repeat uploads or navigation.

## Epic 10: Browser Execution

Goal:
- Use the existing Playwright Edge runtime as a controlled executor.

Tasks:
1. Translate plan steps into browser actions.
2. Verify preconditions before each action.
3. Execute one atomic action.
4. Verify postconditions.
5. Capture evidence.
6. Pause before submit.

Acceptance criteria:
1. Field fills, clicks, and uploads are verified rather than assumed.
2. No final submission occurs without explicit approval.

## Epic 11: Approval And Audit

Goal:
- Keep the user in control and preserve a full record.

Tasks:
1. Store decision logs.
2. Store screenshots and artifacts.
3. Store approval events.
4. Store blocked and overridden trust decisions.

Acceptance criteria:
1. The user can inspect what happened for any job.
2. Overrides are visible and attributable.

## Epic 12: Email Ingestion

Goal:
- Add email as a required later-phase source without weakening trust.

Tasks:
1. Add read-only email intake.
2. Classify job-related emails.
3. Extract and verify links.
4. Link emails to job or application records.
5. Block suspicious mail from reaching execution.

Acceptance criteria:
1. Email does not bypass trust policy.
2. Suspicious mail is flagged before any browser action is attempted.

## Build Order

The recommended delivery order is:

1. keep completed foundations stable
2. strengthen the current trusted end-to-end wedge
3. prove the wedge on real approved pages with evidence
4. close the most painful truthful-completion gaps
5. expand breadth only after repeated proof
6. bring in email only after the core loop has earned it

This order keeps proof ahead of breadth and stops the backlog from turning into scope theater.