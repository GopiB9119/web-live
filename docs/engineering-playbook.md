# Engineering Playbook

## Goal Of This Document

This document explains the best way to build the product in engineering terms.

It answers:
- how to build it
- which architecture is best for this idea
- why that architecture is better than common alternatives
- how implementation should be sequenced
- how developers should test and verify each layer

## Best Build Strategy For This Idea

The best build strategy is:

- local-first
- modular monolith
- deterministic policy before LLM reasoning
- workflow state machine before deep automation
- browser execution as a controlled downstream tool

This is better than starting with:
- a complex multi-agent swarm
- a remote cloud service
- mass auto-apply flows
- one giant LLM prompt controlling everything

## Why A Modular Monolith Is Best First

For this project, a modular monolith is better than microservices.

Why:

1. One user, one machine, one trust boundary.
2. The product is still discovering its final workflow.
3. Local-first storage and policy are easier to audit.
4. Browser execution is already local in this repo.
5. Debugging is much easier when storage, workflow, and policy live together.

Recommended structure:
- one Node.js application layer
- one local SQLite database
- one policy directory
- one local artifacts directory
- one browser execution runtime

## Why We Are Building It This Way

We are building it this way because the difficult part is not clicking buttons.

The difficult part is:
- making sure the job is safe
- making sure the job is worth applying to
- making sure the answers are truthful
- making sure the browser step actually worked
- making sure the system can recover from interruption

That means the build order should prioritize:

1. truth model
2. policy model
3. state model
4. planning model
5. execution model

not the other way around.

## System Layers

### Layer 1: Candidate truth layer

Inputs:
- `Vamsi_banoth_resume.pdf`

Responsibilities:
- extract only explicit facts
- preserve original file path
- expose structured candidate data

Why first:
- everything else depends on what the system is allowed to say and use

### Layer 2: Policy layer

Responsibilities:
- allowlists
- blocklists
- fraud rules
- spam rules
- submission rules

Why second:
- unsafe sources should be rejected before any expensive workflow begins

### Layer 3: Job intake layer

Responsibilities:
- ingest jobs from approved sources
- normalize them into one schema
- capture provenance and source metadata

Why third:
- without consistent job records, scoring and planning become messy and unreliable

### Layer 4: Match and planning layer

Responsibilities:
- score fit
- detect missing information
- create an application plan

Why fourth:
- the browser should not discover the plan on the fly

### Layer 5: Workflow and checkpoint layer

Responsibilities:
- track state transitions
- save checkpoints
- prevent duplicate and skipped steps

Why fifth:
- this is the main defense against agent forgetfulness

### Layer 6: Browser execution layer

Responsibilities:
- execute planned browser steps
- verify results
- store evidence

Why sixth:
- browser automation is only safe when upstream planning and policy are stable

### Layer 7: Email layer

Responsibilities:
- read job-related email later
- classify mail
- route links through trust checks
- connect messages to job records

Why later:
- email widens the threat surface and must not bypass policy

## Recommended Technology Choices

For this repo and idea, the best initial choices are:

1. Node.js for the application layer
2. The existing Playwright Edge MCP runtime for browser execution
3. SQLite for storage
4. JSON policy files for trust rules and source allowlists
5. Small CLI or local review UI first

These choices fit the current repo and reduce integration risk.

## Build Sequence Developers Should Follow

### Step 1: Implement profile extraction

Deliverable:
- deterministic structured profile from the resume

Validation:
- manual comparison between extracted profile and resume text

### Step 2: Implement storage and schemas

Deliverable:
- persistent local entities for jobs, scores, checkpoints, and audit logs

Validation:
- seed data round trip

### Step 3: Implement trusted source registry

Deliverable:
- source classification and domain policy

Validation:
- known safe and unsafe examples

### Step 4: Implement job normalization

Deliverable:
- common job schema across adapters

Validation:
- consistent normalized output across multiple source patterns

### Step 5: Implement trust engine

Deliverable:
- `allow`, `review`, `block` decisions with triggered reasons

Validation:
- rule fixtures for safe, suspicious, and blocked cases

### Step 6: Implement match engine

Deliverable:
- fit score and explanation

Validation:
- good-fit and poor-fit examples

### Step 7: Implement planner

Deliverable:
- field map, missing-field detection, manual input markers

Validation:
- no unsupported answers are fabricated

### Step 8: Implement workflow engine

Deliverable:
- explicit state transitions and checkpoints

Validation:
- resume from interruption without duplicated steps

### Step 9: Connect browser execution

Deliverable:
- execute one planned action at a time

Validation:
- each step has preconditions, postconditions, and evidence

### Step 10: Add approval surface

Deliverable:
- approve, reject, pause, inspect

Validation:
- no irreversible action can occur without approval

### Step 11: Add email ingestion

Deliverable:
- read-only job-related email intake linked into the same trust path

Validation:
- suspicious emails do not bypass policy or open directly into execution

## How This Works End To End

The end-to-end runtime should be:

1. Load candidate profile from resume-backed store.
2. Ingest jobs from trusted connectors.
3. Normalize jobs.
4. Run trust rules.
5. Run fit scoring.
6. Queue results for review.
7. Build application plan for approved jobs.
8. Execute browser actions one step at a time.
9. Verify each step.
10. Save checkpoint and evidence.
11. Stop at submit until user approves.
12. Later, ingest relevant email and link it into the same records.

## Developer Testing Strategy

The best testing strategy is layered.

### Unit tests

Use for:
- rule evaluation
- source classification
- score calculations
- planner outputs
- checkpoint transitions

### Fixture tests

Use for:
- sample job pages
- suspicious URL patterns
- mock recruiter emails
- application question mapping

### Browser workflow tests

Use for:
- upload verification
- field filling checks
- navigation and resume checkpoints

### Review tests

Use for:
- approval gating
- blocked job behavior
- manual-input-required behavior

## Why Not Build With A Single Mega Agent

This is the wrong build approach because:

1. It mixes policy, planning, and execution in one loop.
2. It makes debugging hard.
3. It increases hallucination risk.
4. It hides whether the failure came from trust logic or browser execution.
5. It increases the chance of duplicate or skipped actions.

## Build Quality Rules

Developers working on this system should follow these rules:

1. Never treat action attempt as success.
2. Never let execution bypass trust checks.
3. Never let planning invent unsupported facts.
4. Never let browser success go unverified.
5. Never let chat memory be the only workflow memory.
6. Never optimize speed ahead of correctness for risky steps.

## What "Best" Means For This Product

For this product, the best implementation is not the one that applies to the most jobs.

The best implementation is the one that:

1. protects the user reliably
2. preserves truthfulness
3. keeps a clear audit trail
4. resumes safely after interruption
5. produces high-quality, low-risk applications

That is the engineering standard to use while building.