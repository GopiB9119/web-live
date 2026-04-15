# Build Brief Template

## Purpose

Use this before major implementation.

If this brief is weak, incomplete, or evasive, do not start substantial coding.

This template exists to stop:

- feature-first building
- architecture before product logic
- fake completeness
- agents silently defining the standard

## Brief Status

Set one status only:

- Draft
- Approved To Build
- Re-scope Required
- Kill

## 1. User

Answer in one paragraph:

- Who is the exact user?
- What context are they in when this matters?
- Why are they motivated enough to care?

## 2. Painful Problem

Answer in one paragraph:

- What painful moment or repeated frustration exists now?
- What is bad about current alternatives?
- What is the cost of leaving this unsolved?

## 3. Why Now

Answer in one paragraph:

- Why is this worth solving now instead of later?
- What changed in the environment, tools, market, or user behavior?

## 4. Core Promise

Write one sentence only:

- What exact outcome does the product promise to deliver?

Then add:

- Why this promise is believable.

## 5. Constraints And Invariants

List the rules the system must obey.

Include:

1. trust rules
2. truthfulness rules
3. privacy or safety boundaries
4. workflow constraints
5. what must never happen

## 6. Non-Goals

List what this milestone or product will explicitly not do.

If something is attractive but not necessary for proof, it belongs here.

## 7. Narrow Wedge

Describe the smallest end-to-end slice that proves the core promise.

Answer:

1. What is the smallest useful workflow?
2. What single user journey will prove value?
3. What is deliberately excluded from this slice?

## 8. Proof Plan

State what evidence would prove the wedge is real.

Use concrete proof, not vague confidence.

Examples:

- successful end-to-end run
- stored evidence artifacts
- user decision quality improvement
- reduced failure rate
- measurable reduction in manual effort

## 9. Definition Of Done

Write the exact conditions for calling this done.

Done must include:

1. user outcome
2. trust and safety compliance
3. evidence captured
4. known residual risk
5. what was intentionally not verified

## 10. Kill Criteria

Define when this direction should be stopped or re-scoped.

Examples:

1. user value remains unclear after the wedge is built
2. trust risk is too high for the current approach
3. the idea needs too many features before it becomes useful
4. the system only produces demos, not proof

## 11. Milestone Slice

Define one implementation slice only.

Include:

1. milestone name
2. hypothesis being tested
3. files or modules expected to change
4. validation command or proof activity
5. expected artifact or evidence output

## 12. Decision

End with one of these only:

- Approved To Build
- Re-scope Required
- Kill

If the brief cannot reach Approved To Build honestly, do not proceed.