# Milestone Gate Checklist

## Purpose

This checklist decides whether a milestone is allowed to start, allowed to continue, or must be re-scoped.

If a gate fails, the correct response is to stop, tighten the scope, or change the plan.

## How To Use This

For every meaningful milestone, run these gates in order.

Each gate should end with one of these decisions:

- Pass
- Re-scope
- Stop

## Gate 0: Brief Gate

Do not start implementation until all answers are explicit.

Required:

1. a completed brief based on [docs/build-brief-template.md](build-brief-template.md)
2. a clear user
3. a clear painful problem
4. a one-sentence core promise
5. explicit non-goals
6. defined trust boundaries
7. a definition of done

Fail if:

1. the milestone exists only because it sounds useful
2. the user pain is vague
3. the system promise is broad or fuzzy
4. the team is using architecture to compensate for weak product logic

## Gate 1: Wedge Gate

Check whether the milestone strengthens the current wedge instead of widening the system prematurely.

Required:

1. the milestone serves the current narrow wedge
2. the milestone removes a real blocker or proves a real hypothesis
3. the milestone can be validated end to end

Fail if:

1. the milestone mainly adds breadth
2. the milestone is future-looking but proof-poor
3. the milestone exists to make the system look bigger rather than more credible

## Gate 2: Architecture Gate

Check whether the implementation shape matches the product logic.

Required:

1. trust rules remain upstream of automation
2. browser execution remains downstream of planning and approval
3. durable state exists where interruption would matter
4. the change does not silently bypass invariants

Fail if:

1. the implementation adds convenience by weakening trust or verification
2. the architecture is becoming more general than the proven need
3. the milestone adds hidden coupling that will make proof harder later

## Gate 3: Proof Gate

Check whether the milestone has real evidence, not only code.

Required:

1. a validation activity is defined before implementation starts
2. evidence artifacts or explicit proof outputs are captured
3. risky actions are verified, not assumed
4. residual risk is written down honestly

Fail if:

1. the milestone is declared done without proof
2. static analysis is used where runtime proof is required
3. a step was attempted and counted as completed without verification

## Gate 4: Safety Gate

Check whether the milestone preserves the trust model.

Required:

1. no fabricated candidate information
2. no irreversible action without explicit approval
3. no unsafe source path bypass
4. no evidence gap for high-risk actions

Fail if:

1. the milestone encourages silent automation on risky paths
2. the system can continue after failed verification as if nothing happened
3. the milestone increases fraud, privacy, or reputation risk without a compensating control

## Gate 5: Continue Gate

After validation, decide whether to keep going.

Ask:

1. did this milestone prove meaningful user value?
2. did it remove a dangerous assumption?
3. did it preserve product coherence?
4. is the next milestone truly needed now?

Choose one:

1. Continue
2. Re-scope
3. Stop

## Milestone Scorecard

Use this exact scorecard at milestone close.

1. User outcome proved: Yes or No
2. Core promise strengthened: Yes or No
3. Trust rules preserved: Yes or No
4. Evidence captured: Yes or No
5. Residual risks written down: Yes or No
6. Breadth added without proof: Yes or No

If any of 1 through 5 are No, do not call the milestone done.

If 6 is Yes, re-scope before continuing.

## Current Product Gate Standard

For this repo, a milestone is strong only when it improves one of these:

1. trusted job selection
2. truthful resume-backed planning
3. verified browser execution
4. durable checkpoints and evidence

If a milestone improves none of these, it is probably not important right now.