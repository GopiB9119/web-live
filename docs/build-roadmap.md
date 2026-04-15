# Step-By-Step Build Roadmap For This Repo

## Starting Point

The current repo already provides a solid browser operator base:

- Local Playwright Edge MCP runtime
- Persistent profile support
- Owner locking
- Network allow and block support
- Stable tab initialization

That means the build should not start with browser automation changes.

The right sequence is:
- define resume-backed data
- define trust policy
- define workflow state
- then connect the browser runtime

## Build Strategy

Use incremental milestones where each milestone produces something testable.

This roadmap is a proof order, not a promise to build everything immediately.

Only one wedge should be active at a time.

Current wedge:
- for one user with one resume and one trusted ATS family, move from trusted intake to ready-to-submit with evidence and an explicit stop before submit

Current cut line:
- do not widen source breadth, UI surface, submission machinery, or email workflows until the wedge above is proven on real approved pages

The repo should evolve from:

1. Browser operator only
2. Resume-aware trusted job scout
3. Reviewable application planner
4. Guarded browser autofill assistant
5. Email-aware job workflow system

Treat this as maturity order, not as a mandatory feature inventory.

## Milestone 0: Planning Baseline

Goal:
- Lock the product scope before coding.

Deliverables:
- `docs/mvp-requirements.md`
- `docs/system-architecture.md`
- `docs/build-roadmap.md`
- `docs/trust-policy.md`

Verification:
- User confirms the workflow and safety rules match the intended product.

## Milestone 1: Resume Profile Extraction

Goal:
- Convert `Vamsi_banoth_resume.pdf` into a structured internal profile without altering its contents.

Suggested repo changes:

```text
src/profile/extract-resume.js
src/profile/profile-schema.js
data/profile/
```

Tasks:
1. Add a resume extraction module that reads the PDF.
2. Normalize extracted sections into profile, skills, education, and experience records.
3. Save the original resume path as the upload source.
4. Mark any missing fields as unknown instead of guessing.

Verification:
1. Extracted JSON contains only facts visible in the resume.
2. The original PDF path is preserved.
3. No new candidate claims appear in the output.

## Milestone 2: Local Storage And Checkpoints

Goal:
- Persist profile data, jobs, decisions, and workflow state locally.

Suggested repo changes:

```text
src/storage/db.js
src/storage/repositories/
data/app.db
data/artifacts/
```

Tasks:
1. Add SQLite initialization.
2. Create tables for profile, jobs, risk assessments, match scores, plans, actions, checkpoints, and artifacts.
3. Add repository helpers for read and write access.
4. Add checkpoint save and load support.

Verification:
1. A seeded profile can be stored and reloaded.
2. A fake job can move through states and resume from checkpoint.

## Milestone 3: Trusted Source Registry

Goal:
- Define which sources the agent is allowed to use.

Suggested repo changes:

```text
policy/trusted-sources.json
policy/blocked-patterns.json
src/sources/source-registry.js
```

Tasks:
1. Create an allowlist schema for trusted sources.
2. Distinguish official company sites, approved ATS providers, and approved boards.
3. Define blocked patterns for suspicious hosts and redirects.
4. Add a resolver that classifies incoming URLs by source policy.

Verification:
1. Official domains resolve to `allow`.
2. Unknown domains resolve to `review` or `block`.
3. Redirect chains and mismatches are detected.

## Milestone 4: Job Intake And Normalization

Goal:
- Ingest jobs from trusted sources into a common schema.

Suggested repo changes:

```text
src/sources/adapters/
src/jobs/normalize-job.js
src/jobs/job-schema.js
```

Tasks:
1. Start with one or two source adapters only.
2. Normalize title, company, domain, location, description, and apply flow.
3. Deduplicate jobs by canonical URL and external identifiers.
4. Save raw source metadata for auditing.

Verification:
1. Jobs from different sources produce the same normalized shape.
2. Duplicate URLs do not create duplicate records.

## Milestone 5: Trust Engine

Goal:
- Reject scams, spam, and fraud before any application planning.

Suggested repo changes:

```text
src/trust/evaluate-job.js
src/trust/rules/
```

Tasks:
1. Implement deterministic trust rules from `docs/trust-policy.md`.
2. Produce `allow`, `review`, or `block` decisions.
3. Store triggered rules and human-readable explanations.
4. Prevent blocked jobs from moving forward.

Verification:
1. Known safe examples pass.
2. Suspicious examples are blocked.
3. Borderline examples require review.

## Milestone 6: Resume-Based Match Scoring

Goal:
- Rank jobs by fit using only resume-backed facts.

Suggested repo changes:

```text
src/jobs/score-job.js
src/jobs/score-explanation.js
```

Tasks:
1. Score skill overlap.
2. Score technology overlap.
3. Score role alignment against prior titles and work history.
4. Penalize strong seniority mismatch.
5. Explain the result in plain language.

Verification:
1. Jobs aligned with Java, Spring Boot, Python, React, Angular, Kotlin, Flutter, Azure, and REST APIs score well.
2. Jobs far outside the resume profile score lower.

## Milestone 7: Review Queue

Goal:
- Create a clear approval step before browser work starts.

Suggested repo changes:

```text
src/review/list-jobs.js
src/review/update-decision.js
src/cli/index.js
```

Tasks:
1. Display trust status, fit score, and top reasons.
2. Show missing-information warnings.
3. Support approve, reject, and defer actions.
4. Save reviewer decisions.

Verification:
1. Only approved jobs can move to application planning.
2. User can inspect why a job was flagged.

## Milestone 8: Application Planning

Goal:
- Prepare application answers without fabricating data.

Suggested repo changes:

```text
src/planner/build-application-plan.js
src/planner/answer-from-resume.js
```

Tasks:
1. Detect required fields for a given application flow.
2. Map resume facts to supported answers.
3. Mark unsupported questions as `manual input required`.
4. Always use the original `Vamsi_banoth_resume.pdf` for resume upload.

Verification:
1. Known questions backed by the resume are filled consistently.
2. Unknown questions never receive guessed answers.

## Milestone 9: Browser Execution Integration

Goal:
- Connect the planner to the existing Playwright Edge MCP runtime for one trusted ATS family before broadening support.

Suggested repo changes:

```text
src/workflow/state-machine.js
src/workflow/checkpoint-store.js
src/evidence/evidence-store.js
```

Tasks:
1. Translate application plans into browser actions.
2. Execute one atomic action at a time.
3. Verify page state after each step.
4. Capture evidence for critical transitions.
5. Pause before submit.
6. Do not generalize browser abstractions beyond the needs of the currently proven ATS flow.

Verification:
1. Form filling can resume after interruption.
2. Each critical action has evidence.
3. Final submit is never triggered automatically.
4. At least one real approved page is validated, not only a mock page.

## Milestone 10: Controlled Submission Gate

Goal:
- Keep final submission under direct human control after the earlier milestones are stable.

Suggested repo changes:

```text
src/review/submit-gate.js
```

Tasks:
1. Show final application summary.
2. Show all drafted values and the target site.
3. Require a fresh approval event.
4. Record the approval in the audit log.
5. Keep this gate minimal until repeated real usage proves the need for more infrastructure.

Verification:
1. No application can be submitted without a new approval event.

## Milestone 11: Email Ingestion And Mail-Linked Job Workflows

Goal:
- Add email ingestion as a required later phase after the trusted application core is stable.

This milestone is intentionally deferred until the browser wedge is proven on real pages.

Suggested repo changes:

```text
src/email/ingest-mail.js
src/email/classify-message.js
src/email/link-to-job.js
src/email/mail-schema.js
```

Tasks:
1. Add read-only email ingestion for job-related messages.
2. Classify email into recruiter outreach, confirmation, interview update, rejection, and suspicious mail.
3. Extract links and route them through the existing trust engine.
4. Link messages to known job or application records.
5. Capture email-originated evidence and decision logs.

Verification:
1. Email links are not opened or acted on until trust checks pass.
2. Known application confirmations link to existing application records.
3. Suspicious emails are flagged and blocked from execution.

## Recommended Build Order By Week

### Week 1

- Milestone 1
- Milestone 2
- Seed data and storage validation

### Week 2

- Milestone 3
- Milestone 4
- Trusted source ingestion for a small allowlist

### Week 3

- Milestone 5
- Milestone 6
- Risk and fit scoring demos

### Week 4

- Milestone 7
- Milestone 8
- Review queue and application planning

### Week 5

- Milestone 9
- First guarded autofill flow

### Week 6

- Milestone 10 only if the earlier milestones are stable

### Week 7

- Milestone 11
- Read-only email ingestion and trust-linked email processing

## What Not To Build Early

Do not start with:
- mass auto-apply
- recruiter messaging
- multi-site submit automation
- resume rewriting
- remote hosted service exposure

Also do not start with:
- deep email automation before the trust engine and audit path are stable

These features increase risk before the trust and checkpointing layers are proven.

## Definition Of Roadmap Success

This roadmap succeeds if the repo evolves into a system that:

1. Uses the existing resume file as-is.
2. Works only on trusted jobs.
3. Explains why jobs are safe or unsafe.
4. Avoids fabricated answers.
5. Executes browser steps carefully and resumably.
6. Requires human approval before submission.
7. Ingests job-related email safely as a later required capability without bypassing trust policy.