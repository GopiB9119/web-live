# Owner Operating System

## Why This Exists

This document exists to stop the most common failure in agent-assisted product building:

- fast output with weak product logic
- feature growth without proof of value
- architecture chosen before the product is understood
- agents silently setting the quality bar
- humans accepting motion as progress

The goal is to make the build process behave more like a strong product owner and less like an eager demo generator.

## Operating Files

Use these documents together:

1. [docs/build-brief-template.md](build-brief-template.md) before major implementation
2. [docs/roadmap-ruthless-audit.md](roadmap-ruthless-audit.md) when checking whether scope is drifting
3. [docs/milestone-gate-checklist.md](milestone-gate-checklist.md) before marking milestones as done

## Core Thesis

The main thing is not feature count.

The main thing is:

1. what painful problem is being solved
2. why a user would care right now
3. why this solution is more trustworthy or more useful than alternatives
4. what proof would show that it is actually working

A small, sharp product with strong logic can beat a large, noisy product with more code.

## What Agents And Humans Get Wrong

Agents and humans usually fail in similar ways.

### 1. They start coding before the product is defined

Symptoms:
- architecture appears before product rules
- tasks exist before success criteria exist
- code exists before the team can explain the core user outcome

### 2. They confuse output with value

Symptoms:
- lots of files
- lots of features
- lots of UI
- unclear reason anyone should care

### 3. They let the implementation choose the product

Symptoms:
- product scope is defined by what is easiest to code
- the system grows around tools instead of user need
- technical convenience becomes strategy

### 4. They let the agent set the standard

Symptoms:
- architecture is accepted because it sounds sophisticated
- fake completeness is treated as done
- shallow reasoning is mistaken for product judgment

### 5. They build without proof loops

Symptoms:
- no success metric
- no kill criteria
- no evidence that the core user promise is real

## Ruthless Owner Rules

These rules should govern the product.

### Rule 1: The owner sets the standard

The agent can help think, structure, and implement.
The agent must not define what good looks like.

The standard must come from explicit rules, constraints, and evidence.

### Rule 2: Ideas are upstream of features

Features matter only after the idea is strong.

If the product idea is weak, more features only hide the weakness.

### Rule 3: A narrow wedge is mandatory

Every product needs one sharp wedge.

That wedge is the smallest end-to-end flow that proves the core promise.

Without a wedge, teams build systems that are broad, expensive, and directionless.

### Rule 4: Trust and failure modes come before automation

If the system can cause harm, wrong submissions, data leaks, fraud exposure, or reputation damage, those risks must be defined before the automation expands.

### Rule 5: Done must be defined before building

If the team cannot say what done means, it cannot know whether progress is real.

### Rule 6: Proof beats explanation

Do not accept:
- "it should work"
- "the architecture is scalable"
- "the feature is implemented"

Accept:
- evidence
- logs
- checkpoints
- successful end-to-end verification
- clear user outcome

### Rule 7: Coherence is non-negotiable

Every major decision should fit the same product logic.

If trust rules, workflow, architecture, and execution are not aligned, the product is drifting.

### Rule 8: Ruthless prioritization is required

The product should not ask:
- what else can we add?

It should ask:
- what is the smallest thing that proves this should exist?

## Real-World Product Build Sequence

This is closer to how strong teams build.

### Stage 0: Problem Selection

Decide:

1. who the user is
2. what painful situation they are in
3. what the current bad alternatives are
4. why the problem matters now
5. what must never happen

Output:
- one clear user
- one clear painful job to be done
- one clear failure boundary

### Stage 1: Product Logic

Decide:

1. what promise the product makes
2. why the promise is believable
3. what trust conditions are required
4. what is out of scope
5. what proof will show the promise is real

Output:
- product logic
- constraints
- non-goals
- proof plan

### Stage 2: System Rules

Only now define:

1. invariants
2. workflow states
3. approval gates
4. trust rules
5. data model
6. evidence requirements

Output:
- system design that protects the product promise

### Stage 3: Narrow Wedge MVP

Build the smallest end-to-end path that proves the core value.

Not the most features.
Not the broadest platform.

Output:
- one real flow that can be tested and judged honestly

### Stage 4: Validation

Measure:

1. did the user get the promised value?
2. did the system behave safely?
3. what broke?
4. what confused the user?
5. what must be removed or tightened?

Output:
- evidence
- learning
- kill, continue, or re-scope decision

### Stage 5: Expansion

Only after proof should the system grow.

Growth should happen in this order:

1. make the wedge more reliable
2. reduce failure rate
3. improve clarity and speed
4. add adjacent capability
5. widen scope carefully

## How Real Products Earn Interest

People do not care because a system has many features.

People care when the product has:

### 1. A sharp problem

The pain is obvious and specific.

### 2. A believable promise

The value is easy to explain in one sentence.

### 3. Low trust tax

The user does not feel unsafe, tricked, or confused.

### 4. Fast time to value

The product proves itself quickly.

### 5. A strong wedge

The product is better at one important thing, not average at many things.

### 6. Coherence

The idea, product logic, workflow, and execution all point in the same direction.

## What Must Exist Before Significant Coding

Before building a substantial feature or subsystem, force answers to these questions.

### Product Questions

1. Who exactly is this for?
2. What painful moment are we solving?
3. Why does it matter now?
4. What does the user want to avoid?
5. What would make the user trust this system?

### Logic Questions

1. What is the core promise?
2. What is the narrow wedge?
3. What is explicitly out of scope?
4. What can go wrong?
5. What evidence would prove the promise?

### Build Questions

1. What is the smallest end-to-end slice?
2. What architecture is truly required now?
3. What should remain manual for safety?
4. What data and state must be durable?
5. What is done?

If these are not answerable, the right next step is not coding.
The right next step is clarification, scoping, or rewriting the plan.

## Definition Of Done

Done does not mean:

- the code compiles
- the demo looks good
- the agent says the feature is implemented

Done means:

1. the intended user outcome is real
2. the product rules were obeyed
3. important failure modes were handled or explicitly blocked
4. the system state is durable and resumable where required
5. evidence exists for risky or important steps
6. the implementation matches the architecture and trust model
7. residual risk is known and stated clearly

## Kill Criteria

Kill or re-scope a direction when any of these are true:

1. the team cannot explain why a user would care
2. the idea needs too many features before it becomes useful
3. the trust model is weak or undefined
4. the architecture is doing more work than the product logic
5. the agent is filling in too many important decisions implicitly
6. the system looks impressive but has weak proof of value

## How To Use Agents Properly

Agents are useful when they are constrained and judged correctly.

### Use agents for:

1. structuring options
2. generating drafts
3. exploring tradeoffs
4. implementing well-defined slices
5. validating against explicit rules

### Do not use agents for:

1. setting the product vision by default
2. deciding what matters without constraints
3. inventing done criteria
4. silently expanding scope
5. confusing quantity with progress

### Good prompt shape for serious product work

Tell the agent:

1. the user and painful problem
2. the core promise
3. non-goals
4. trust boundaries
5. what must never happen
6. proof requirements
7. how to challenge weak ideas

### Required agent behavior for this repo

The agent should:

1. challenge incoherent product logic
2. identify missing rules before coding
3. prefer narrower milestones over wider scope
4. refuse fake completeness
5. surface residual risk and missing proof

## Operating Mode For This Repo

For this product, the build logic is:

1. resume truth comes first
2. trust rules come before automation
3. workflow and checkpoints come before broad browser depth
4. browser execution is a controlled downstream layer
5. human approval remains mandatory for irreversible actions

This means the system should be built like a careful operator, not a volume bot.

## Practical Command To Use On Every Milestone

Before approving a milestone, ask:

1. What user value did this milestone prove?
2. What rule did it strengthen?
3. What dangerous assumption still exists?
4. What should be cut, not added?
5. What evidence says we should continue?

If those answers are weak, the next step is not more code.

## Final Standard

The product should be built with this order of importance:

1. idea quality
2. product logic
3. trust and failure control
4. coherent architecture
5. verified execution
6. features

That is the standard.
The agent follows it. The codebase follows it. The product follows it.