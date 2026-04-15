# Resume Job Agent Product Handbook

## Why This Document Exists

The earlier planning documents define scope, architecture, roadmap, and trust rules.

This handbook explains the practical side:
- why this product should exist
- who it is for
- when automation should and should not run
- how real developers build systems like this in production
- how features should be broken down into tasks
- how execution should behave when browser automation is imperfect
- how to stop the agent from forgetting state or claiming a step is done when it is not

This document is intentionally operational. It is meant to guide implementation, review, and future discussions.

## Product Thesis

Most job bots fail for one of two reasons:

1. They optimize for speed instead of trust.
2. They let one agent try to do too many things at once.

That creates bad outcomes:
- applying to scam jobs
- filling wrong fields
- uploading the wrong file
- skipping verification
- repeating actions twice
- losing context halfway through a multi-step flow
- pretending something completed when it did not

The correct product is not a mass auto-apply tool.

The correct product is a trusted application system that works in small verified steps:

1. understand the candidate from the resume
2. find jobs only from trusted sources
3. reject risky opportunities early
4. match jobs against actual profile evidence
5. prepare answers carefully
6. execute browser steps with verification after each step
7. stop before final submission unless the user approves

## Why This Product Matters

### Candidate safety

Job seekers are high-value scam targets. Fraudsters often ask for:
- money
- identity documents
- off-platform contact
- sensitive personal information too early

The agent must protect the user from those flows.

### Candidate truthfulness

Many LLM systems invent details when forms ask for missing fields. That is unacceptable for job applications.

This system must prefer:
- `manual input required`

over:
- guessed answers

### Workflow reliability

Browser tools are useful, but they are not enough by themselves.

A browser executor can click, scroll, type, and upload, but it still needs:
- task planning
- preconditions
- postconditions
- retries
- evidence
- checkpointing

Without these layers, automation becomes brittle.

## Who This Product Is For

### Primary user

- The candidate represented by `Vamsi_banoth_resume.pdf`

### Secondary users in a real-world product

If this product were built as a mature internal or commercial system, the user roles would be:

1. Candidate
   Uses the system to review jobs, approve actions, and supply missing information.
2. Operator
   Watches job intake, reviews flagged cases, and approves high-risk transitions.
3. Policy maintainer
   Updates trusted source allowlists, blocked domains, and fraud rules.
4. Automation engineer
   Maintains the browser execution layer and selector logic.
5. Backend engineer
   Owns storage, workflow state, job normalization, and integrations.
6. QA and trust reviewer
   Tests failure modes, fraud handling, and step verification quality.

For your MVP, these roles are effectively collapsed into one person: you.

## What The System Must And Must Not Do

### Must do

1. Use the resume as the source of truth.
2. Keep the original resume file for upload.
3. Search only approved job sources.
4. Run trust checks before planning or filling.
5. Explain every trust decision.
6. Verify every browser step.
7. Record what was done and why.
8. Pause for approval before submission.

### Must not do

1. Rewrite the resume in MVP.
2. Guess unsupported answers.
3. Apply on untrusted sites.
4. Send recruiter messages automatically.
5. Skip verification for speed.
6. Depend on chat memory to remember workflow state.

## When To Automate And When Not To Automate

### Good automation targets

These are safe and repetitive:

1. Resume parsing
2. Job source classification
3. Duplicate detection
4. Trust rule evaluation
5. Resume-to-field mapping
6. Page state verification
7. Screenshot capture
8. Audit logging
9. Re-checking whether a field was actually filled

### Human-in-the-loop tasks

These should remain manual or approval-gated:

1. Final submit
2. Any answer not supported by the resume
3. Any suspicious or new source
4. Any document upload besides the original resume
5. Any recruiter outreach
6. Any job that asks for sensitive information unusually early

## How Real-World Teams Build Systems Like This

Real developers do not start by telling an agent to apply everywhere.

They usually build in layers.

### Phase 1: Truth model

First they define the source of truth.

In this case:
- one resume PDF
- local policy files
- local storage for state and evidence

Why first:
- If the system does not know what facts are allowed, everything downstream becomes unsafe.

### Phase 2: Deterministic policy

Then they define the rules that do not require LLM judgment.

Examples:
- trusted domains
- blocked domains
- payment-request detection
- suspicious contact channels
- submission approval rules

Why second:
- Fraud prevention should not depend on a model "feeling" suspicious.

### Phase 3: State model

Then they define the workflow states.

Examples:
- discovered
- trust_checked
- blocked
- approved_for_fill
- browser_filling
- ready_to_submit

Why third:
- Without explicit states, agents forget where they were and repeat or skip work.

### Phase 4: Browser execution

Only after that do they connect browser automation.

Why fourth:
- Clicking is the easy part.
- Knowing whether clicking was the correct action is the hard part.

### Phase 5: Review and evidence

Finally they add:
- audit logs
- screenshots
- checkpoints
- approval records

Why fifth:
- Reliable systems are debuggable systems.

## Core Feature Map

These are the major product capabilities and what each one means in practice.

### 1. Policy engine

Purpose:
- Enforce trusted-job-only behavior.

What it holds:
- allowlists
- blocklists
- risk patterns
- submit rules
- required approval gates

Why it exists:
- So the system cannot accidentally proceed just because an LLM response sounded confident.

Implementation shape:
- JSON or structured rule files
- deterministic evaluation code
- versioned decision logs

### 2. Candidate profile service

Purpose:
- Maintain a structured version of the resume and later user-supplied preferences.

What it includes in MVP:
- contact details
- summary
- skills
- education
- experience

What it should not include in MVP unless you provide it:
- salary preference
- visa data
- notice period
- LinkedIn URL
- portfolio links

Why it exists:
- Application planning should consume structured candidate data, not keep re-reading the PDF blindly.

### 3. Job connectors

Purpose:
- Bring job opportunities into the system from approved places.

How they should work:
- small number of connectors first
- each connector normalizes source-specific structure
- each connector saves raw and normalized data

Where to apply jobs from in MVP:
- official company career pages
- approved ATS domains
- carefully allowlisted job boards

Where not to apply automatically:
- random aggregator sites
- messaging-only opportunities
- unknown external forms
- suspicious redirects

### 4. Trust engine

Purpose:
- Decide whether a job is allowed, blocked, or needs review.

What it checks:
- domain validity
- redirect chains
- recruiter identity
- payment risk
- privacy risk
- duplicate patterns
- spam indicators

Why it exists:
- The best job application system is useless if it sends the candidate into fraudulent flows.

### 5. Match engine

Purpose:
- Tell whether a job is worth effort.

What it checks:
- skill overlap
- technology overlap
- title alignment
- seniority fit
- location compatibility if known
- salary compatibility only if user gives salary later

Why it exists:
- Trust alone is not enough. A safe job can still be a poor fit.

### 6. Application planner

Purpose:
- Translate a job plus candidate profile into an application plan.

What it determines:
- fields that can be filled automatically
- fields that need manual input
- documents needed
- browser actions required

Why it exists:
- Good browser automation is planned, not improvised.

### 7. Browser executor

Purpose:
- Perform the approved steps on real websites.

What your current repo already provides:
- local Playwright Edge control
- owner locking
- persistent session support
- block and allow origin support

What still needs to be added above it:
- step verification
- action planning
- field completion checks
- upload verification
- evidence capture

### 8. Audit log

Purpose:
- Keep a durable record of what happened.

What it should store:
- source URL
- resolved URL
- decision reason
- risk score
- match score
- filled field values or references
- screenshots
- approval events

Why it exists:
- If something goes wrong, you need to know whether the planner, trust engine, or browser step failed.

### 9. Approval UI

Purpose:
- Put the human back in control.

What it should allow:
- approve
- reject
- pause
- edit manually
- inspect evidence

Why it exists:
- High-impact actions need a clear review surface, not only terminal logs.

## Feature Tiers

### Tier 1: MVP essentials

1. Resume extraction
2. Local candidate profile
3. Trusted source allowlist
4. Job normalization
5. Trust scoring
6. Match scoring
7. Review queue
8. Application plan generation
9. Browser autofill with verification
10. Final approval gate

### Tier 2: Strong next features

1. Interview and recruiter response tracking
2. Better duplicate clustering across boards
3. Resume-safe cover letter generation
4. Preferences management

### Tier 2A: Required post-MVP capability

1. Email ingestion for job-related mail

Why it is separate:
- It is required for the final system.
- It should not be built before the trust engine, audit path, and checkpointing are stable.

### Tier 3: Later advanced features

1. Multi-site application templates
2. Feedback learning from applied jobs
3. Resume variants, only if the user explicitly approves that direction later
4. Calendar and interview workflow support

## Real Execution Model

This is how the system should behave for one job.

1. Intake the job.
2. Resolve the final domain.
3. Run trust policy.
4. Stop if blocked.
5. Score the job against the resume.
6. Ask the user to approve pursuing it.
7. Build a field-by-field application plan.
8. Open the page in the browser executor.
9. Before each action, check preconditions.
10. Perform one action.
11. After the action, verify the expected result.
12. Save checkpoint and evidence.
13. Repeat until the form is complete.
14. Pause before final submit.

The key rule is:
- Never treat "action attempted" as "action completed".

## Browser Reliability: What Goes Wrong In Practice

You specifically called out real problems like:
- clicking not working properly
- scrolling not enough
- search and understanding being weak
- upload fields not actually receiving the file
- the agent believing something is done when it is not
- the agent forgetting what step it is on

These are normal problems in browser automation. The solution is not "use a smarter model" alone. The solution is execution discipline.

## Step Execution Contract

Every browser step should have five parts:

1. Intent
   What the step is trying to achieve.
2. Preconditions
   What must already be true before the step runs.
3. Action
   The actual click, type, scroll, select, or upload.
4. Verification
   What proves the action succeeded.
5. Recovery
   What to do if verification fails.

Example:

Action: upload resume
Preconditions:
- correct page is open
- upload input is visible or accessible
- the resume file exists
Verification:
- input has selected file name
- page shows uploaded document chip, label, or success state
- no validation error is visible
Recovery:
- retry with resolved file input selector
- if still failing, pause and flag manual intervention

## Double-Check Rules

For important actions, one check is not enough.

Use double-check verification for:
- file uploads
- form submission readiness
- multi-step navigation
- identity and contact fields
- resume attachment presence
- success messages

Double-check means verifying with at least two signals.

Examples:

### Click success verification

Signal 1:
- URL changed, modal opened, or section advanced

Signal 2:
- expected target element became visible or enabled

### Scroll success verification

Signal 1:
- target element enters viewport

Signal 2:
- page scroll position changed enough to reach intended region

### Search success verification

Signal 1:
- search input value matches intended text

Signal 2:
- results container refreshed or result count changed

### File upload success verification

Signal 1:
- file input contains a selected file

Signal 2:
- UI displays uploaded resume name or uploaded state indicator

### Done-not-done verification

Signal 1:
- no validation error is shown

Signal 2:
- required field is visibly populated or marked complete

## Do Not Optimize Away Verification

You said not to prioritize speed if it harms correctness. That is the right constraint.

This system should optimize in this order:

1. trust
2. correctness
3. resumability
4. explainability
5. speed

If speed conflicts with verification, verification wins.

## How To Handle Clicking, Scrolling, Opening, Searching, And Understanding

### Clicking

Problems:
- overlay intercepts click
- element exists but is disabled
- multiple similar buttons exist

Design rule:
- resolve intended action target semantically first
- verify visible, enabled, and context-correct element
- click only one target
- verify resulting state change

### Scrolling

Problems:
- lazy-loaded sections
- sticky headers hiding elements
- nested scroll containers

Design rule:
- scroll the correct container, not always the whole page
- verify target is visible and interactable after scroll

### Opening

Problems:
- wrong tab gets focus
- new window opens
- modal steals interaction

Design rule:
- track page identity using URL, title, and target landmark
- re-resolve the active page after every navigation or popup

### Searching

Problems:
- delayed results
- stale results shown from previous query
- suggestions list instead of results page

Design rule:
- treat search as a state change, not just text entry
- verify query value and results refresh

### Understanding

Problems:
- page text is ambiguous
- multiple forms exist
- site hides labels or uses custom widgets

Design rule:
- combine DOM structure, text cues, and page landmarks
- if page intent is still unclear, pause instead of guessing

## Why Not Rely On API Calls For Core Work

You asked not to depend on API calls for getting the work done quickly.

That is reasonable for this project.

Recommended principle:
- use local scripts, local storage, local policy, and real browser execution as the primary control path

Use APIs only when all of the following are true:
- the API is official
- it is stable
- it reduces risk rather than hiding browser state
- the same action can still be audited clearly

Avoid designing the MVP around:
- unofficial scraping APIs
- third-party remote orchestration dependencies
- black-box job aggregation services that hide source provenance

## Email Handling For Job Workflows

You mentioned checking emails about jobs more accurately.

That should be a planned feature, but with limits.

### Required later-phase email use cases

1. Detect new recruiter or application emails.
2. Classify email into categories:
   - application confirmation
   - recruiter outreach
   - interview update
   - rejection
   - suspicious mail
3. Extract employer, role, date, and next action.
4. Link emails to a job application record.

### Email safety rules

1. Do not click links from email blindly.
2. Resolve and verify the target domain before opening in the browser executor.
3. Treat email links as untrusted until domain checks pass.
4. Never download attachments automatically from suspicious senders.

### Why email belongs after MVP but remains required

Email increases value, but it also increases attack surface.

So email should be added only after:
- trust engine exists
- domain validation exists
- evidence logging exists

That sequencing does not make email optional. It means email is a committed later-phase capability that should be built after the trusted core workflow is proven.

## Anti-Forgetting Design

You specifically said agents forget what they are doing. That is correct.

You do not solve this by asking the LLM to remember harder.

You solve it with system design.

### The correct solution

1. Explicit state machine
2. Persistent checkpoint after every meaningful step
3. Per-job task record
4. Precondition and postcondition checks
5. Idempotent actions where possible
6. Evidence-backed completion rules

### What to persist after every step

For each job application, persist:
- job ID
- current state
- current URL
- last completed step ID
- last verification result
- latest screenshot path
- pending manual questions
- approval status

### Why this matters

If the chat ends or the process crashes, the system should resume from stored state rather than memory.

## How To Prevent Repeating Or Skipping Actions

Use action IDs and completion rules.

Each action should have:
- a stable action ID
- input payload
- expected result
- verification status
- retry count

Before an action runs:
- check whether it was already completed successfully

After an action runs:
- do not mark complete until verification passes

This avoids problems like:
- uploading the same resume twice
- pressing next twice
- submitting before required fields are filled

## Recommended Execution Policies

### Policy 1: One irreversible action at a time

Examples of irreversible actions:
- submit
- send message
- confirm final application

These always require approval.

### Policy 2: Two-pass verification for high-risk steps

High-risk steps include:
- uploads
- final review pages
- domain changes
- sensitive field entry

### Policy 3: Retry once, then pause

Do not loop endlessly.

If a step fails:
1. retry with better targeting once
2. if still failing, save evidence and pause

### Policy 4: Unknown means manual review

If the system cannot confidently classify a source, answer a question, or verify a step, it must not improvise.

## How Developers Break This Into Tasks

Real implementation work should be broken into small, testable tasks.

### Example task set for profile extraction

1. Parse PDF text.
2. Extract contact block.
3. Extract summary.
4. Extract skills by category.
5. Extract experience list.
6. Save structured JSON.
7. Compare output against resume text manually.

### Example task set for trust engine

1. Build allowlist format.
2. Build blocklist format.
3. Implement domain resolution.
4. Implement redirect evaluation.
5. Implement payment and privacy rule checks.
6. Produce decision reason output.
7. Test on safe, suspicious, and blocked examples.

### Example task set for browser execution

1. Open job page.
2. Resolve current page identity.
3. Locate application form.
4. Build field map.
5. Fill one field.
6. Verify the field state.
7. Save checkpoint.
8. Continue.

## How Process And Execution Should Be Managed

The development process should be:

1. define a single milestone
2. define exact acceptance criteria
3. implement the smallest slice
4. verify it with saved evidence
5. only then move forward

Do not develop this system by writing one giant prompt and hoping it works end to end.

## What We Still Need To Discuss Later

The current docs define the base system, but these product decisions still need explicit discussion before deeper implementation:

1. Which exact job sources should be allowlisted first?
2. Should the first review UI be CLI-based or a small local web UI?
3. Should email ingestion be read-only at first?
4. How should candidate preferences be collected if they are not present in the resume?
5. Which application sites should be automated first for reliable form filling?
6. What proof is required before the system can say a job is fully applied?

## Practical Product Rule Set

If you want one short definition of the product, it is this:

Build a local, resume-truthful, trusted-job-only application system that works in verified steps, remembers workflow state outside the chat, and never treats browser actions as complete until it proves they succeeded.

That is the standard the implementation should follow.