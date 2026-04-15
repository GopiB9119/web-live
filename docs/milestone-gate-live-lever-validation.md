# Milestone Gate: Live Lever Validation

## Scope

This gate review decides whether the repo should begin the live Lever validation milestone defined in [docs/build-brief-live-lever-validation.md](build-brief-live-lever-validation.md).

## Gate 0: Brief Gate

Decision: Pass

Reason:

1. The milestone has a completed brief.
2. The user, painful problem, core promise, non-goals, trust boundaries, and definition of done are explicit.
3. The brief names a narrow slice instead of a generic browser-expansion effort.

## Gate 1: Wedge Gate

Decision: Pass

Reason:

1. The milestone strengthens the current wedge instead of broadening the system.
2. It tests the main remaining uncertainty between mock proof and real product proof.
3. It stays limited to one ATS family and one end-to-end user journey.

## Gate 2: Architecture Gate

Decision: Pass

Reason:

1. Trust remains upstream of browser execution.
2. Planning remains upstream of execution.
3. Checkpoints and evidence remain first-class.
4. No new architecture layer is required before proof.

Constraint:

- If implementation starts drifting into broad multi-site abstractions, this gate should be re-opened and likely changed to Re-scope.

## Gate 3: Proof Gate

Decision: Pass

Reason:

1. The milestone has a specific runtime proof activity on a real approved page.
2. Evidence outputs are named in advance.
3. Mock-only success is explicitly rejected as insufficient.

Condition:

- The milestone may start, but it may not be called done until a real approved Lever page produces stored evidence and a trustworthy end state.

## Gate 4: Safety Gate

Decision: Pass

Reason:

1. The milestone preserves the no-fabrication rule.
2. It preserves the stop-before-submit rule.
3. It preserves trusted-source and review requirements.
4. It treats unsupported questions as blockers or manual input instead of silent automation.

Condition:

- Any attempt to add convenience by weakening verification, approval, or evidence requirements should immediately fail this gate.

## Gate 5: Continue Gate

Decision: Pending

Reason:

This gate depends on actual live-page validation results, not planning quality alone.

Questions to answer after the run:

1. Did the milestone prove meaningful user value on a real page?
2. Did it remove the real-page execution uncertainty?
3. Did it preserve product coherence and trust?
4. Is the next milestone genuinely needed, or should the current wedge be tightened further first?

## Start Decision

Continue

This milestone is allowed to start.

The next concrete action is to choose one explicitly approved Lever-hosted target URL and run the end-to-end validation flow against it with evidence capture enabled.