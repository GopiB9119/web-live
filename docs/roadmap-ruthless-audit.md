# Roadmap Ruthless Audit

## Purpose

This document reviews the current roadmap and backlog against the owner operating system.

The goal is not to praise activity.
The goal is to cut scope illusion and keep the product honest.

## Audit Verdict

The current direction is mostly structurally correct, but it still carries a real risk of overbuilding.

What is correct:

1. resume truth is upstream of automation
2. trust rules are upstream of execution
3. checkpoints and evidence are treated as core, not optional
4. browser execution is positioned as downstream infrastructure

What is still risky:

1. the roadmap can be read as a completeness plan instead of a proof plan
2. too many future capabilities are visible at once
3. there is still temptation to generalize before one sharp wedge is proven

## Strong Parts That Should Stay

Keep these as first-class standards:

1. local-first architecture
2. deterministic trust before automation
3. resume-backed truthfulness only
4. explicit workflow state and checkpointing
5. human approval before irreversible actions

These are not feature preferences. They are product integrity rules.

## Where The Roadmap Drifts

### 1. It still looks broader than the proof wedge

The roadmap names many capabilities, which is useful for vision, but dangerous for execution.

Risk:
- the team may start treating future completeness as current necessity

Correction:
- treat only one end-to-end wedge as active at a time

### 2. UI risk is higher than it needs to be

The system does need review and approval, but a broad local UI is not yet the proof point.

Risk:
- building interface surface before proving the underlying judgment and execution loop

Correction:
- keep CLI and evidence-first review until the wedge proves itself

### 3. Connector breadth is an overbuild trap

Multiple job sources sound attractive, but they can hide weak validation discipline.

Risk:
- time is spent on source breadth instead of trusted end-to-end proof

Correction:
- stay narrow on one ATS family until the core loop is reliable

### 4. Email remains strategically correct but operationally distracting

Email is required later, but it is not part of the proof wedge today.

Risk:
- deferred-required work still consumes decision energy too early

Correction:
- keep email in the architecture, but out of current build focus until core proof is stronger

### 5. Submission infrastructure can become ceremonial overbuild

Explicit approval gates are required. A large submission subsystem is not yet required.

Risk:
- creating heavyweight gate machinery before the system has earned the need for it

Correction:
- keep submission approval simple, explicit, and manual until repeated real use proves a deeper layer is necessary

## Cuts And Deferrals

These should be treated as deferred unless directly required by the current wedge.

1. More than one or two source adapters at once
2. A broad local review UI
3. Generic multi-site abstraction beyond proven needs
4. Deep email workflows before the core browser loop is validated on real trusted pages
5. Any feature that improves polish without improving proof, trust, or coherence

## Recommended Wedge

The right current wedge for this repo is:

For one user with one resume and one trusted ATS family, discover a trusted job, score it, approve it, build a truthful application plan, autofill the form carefully, capture evidence, and stop before submit.

That wedge is strong because it proves:

1. the product can find something worth doing
2. the product can stay truthful
3. the product can act safely in the browser
4. the product can preserve evidence and workflow memory

## Immediate Priority Order

Use this order for near-term work.

1. Enforce brief-first and gate-first product discipline.
2. Prove one trusted-source end-to-end loop repeatedly.
3. Strengthen real-page evidence and failure handling.
4. Improve manual-gap handling only where it blocks the wedge.
5. Expand breadth only after repeated proof.

## What Counts As Real Proof Now

The following count as real proof:

1. one real approved ATS job goes from intake to ready-to-submit with evidence
2. unsupported questions are blocked instead of fabricated
3. checkpoints allow interruption and safe continuation
4. browser actions are verified, not merely attempted

The following do not count as real proof:

1. more docs without sharper decisions
2. more adapters without repeated end-to-end validation
3. more UI without improved user outcome
4. more code that broadens the system without reducing risk or increasing proof

## Recommended Next Standard

Every future milestone should answer:

1. what user value did this prove?
2. what dangerous assumption did this remove?
3. what did we deliberately not build?
4. what evidence says we should continue?

If those answers are weak, the roadmap is drifting and should be corrected before more code is added.