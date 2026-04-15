# Build Brief: Live Lever Validation

## Purpose

This brief defines the next active milestone for the repo.

It exists to stop the project from jumping from mock-form proof to broad browser capability work without first proving one real trusted ATS flow.

## Brief Status

Approved To Build

## 1. User

The user is Vamsi Banoth, acting on his own local machine, reviewing and applying to software roles using only the facts already present in his resume. This matters when he has found a job that looks relevant but does not want to manually re-enter the same truthful application data or risk unsafe automation that could invent answers, apply to the wrong job, or submit prematurely.

## 2. Painful Problem

The current painful moment is the gap between a safe internal plan and a real external application page. Manual browser entry is repetitive and easy to get wrong, while generic autofill tools and broad browser agents are unsafe because they can guess unsupported answers, act on the wrong page, or continue too far. If this remains unsolved, the product stays stuck at mock or CLI proof and does not earn the right to expand.

## 3. Why Now

This is worth solving now because the repo already has the upstream layers that make real validation meaningful: resume-backed truth, trust evaluation, workflow state, checkpoints, planning, and a guarded browser runner proven on a local mock form. The next real uncertainty is not more architecture. It is whether the current system can safely complete supported steps on a real approved application page without breaking the trust model.

## 4. Core Promise

For an approved Lever-hosted job application, the system can take one truthful application from trusted intake to ready-to-submit with verified browser actions, stored evidence, and no fabricated answers.

Why this promise is believable:

- Lever intake already exists in the repo.
- The planner already produces truthful step data or blocks unsupported answers.
- The browser runner already performs verified field discovery, uploads, fills, screenshots, and a hard stop at review-before-submit.
- A mock form run has already succeeded, so the next risk is real-page variation, not basic execution plumbing.

## 5. Constraints And Invariants

1. Only resume-backed candidate facts may be filled automatically.
2. Only approved and trusted source paths may reach execution.
3. Unsupported questions must remain blocked or manual, never guessed.
4. Final submission must not happen automatically.
5. Evidence must be captured for discovery and critical execution steps.
6. The milestone is limited to one ATS family: Lever-hosted applications.
7. Work stays local-first and uses the existing checkpointed workflow.
8. Real-page validation must use a specifically approved target URL, not an arbitrary live site.
9. Browser convenience must not bypass trust, review, or verification.
10. The milestone must not quietly expand into multi-site abstraction.

## 6. Non-Goals

1. Multi-ATS support.
2. Broad UI or dashboard work.
3. Email ingestion.
4. Automatic submission.
5. Generic widget coverage for every possible application control.
6. Rewriting the planner, trust engine, or storage model unless real-page proof shows an actual blocker.
7. Making the system look complete beyond the current wedge.

## 7. Narrow Wedge

1. The smallest useful workflow is: fetch one trusted Lever job, review and approve it, build a truthful application plan, discover the real form, execute safe supported steps, capture evidence, and stop at review-before-submit.
2. The single user journey is Vamsi taking one approved Lever-hosted job from trusted intake to a ready-to-submit state on a real page without manual re-entry of the supported fields.
3. Deliberately excluded from this slice are other ATS families, recruiter email workflows, autonomous submit, broad UI work, and any generalization that is not necessary to make this one loop reliable.

## 8. Proof Plan

Real proof for this milestone is:

1. At least one approved live Lever-hosted application page reaches `ready_to_submit` using the stored application plan.
2. Discovery evidence is captured as JSON plus screenshots.
3. Execution evidence shows which fields were resolved, filled, verified, or blocked.
4. Unsupported questions remain manual or blocked instead of fabricated.
5. Checkpoints make the run inspectable and resumable if interrupted.

Validation activity:

```powershell
npm run job:fetch -- --url <approved-lever-job-url>
npm run review:jobs -- decide --job-id <job-id> --decision approve --notes "Approved for live Lever validation"
npm run plan:application -- --job-id <job-id> --fields full_name,email,phone,location,resume_file_path,professional_summary
npm run execute:plan -- discover --job-id <job-id> --headless false
npm run execute:plan -- run --job-id <job-id> --headless false
```

Evidence to inspect:

- `data/artifacts/job-<job-id>/`
- execution evidence records in SQLite
- plan and checkpoint state transitions

## 9. Definition Of Done

This milestone is done only if all of the following are true:

1. One real approved Lever application reaches `ready_to_submit`.
2. The system fills only supported resume-backed answers.
3. No final submission occurs.
4. Screenshots, discovery output, and execution evidence are stored.
5. Any unsupported or ambiguous fields are clearly blocked or marked manual.
6. The residual risks are written down honestly after the run.
7. The result is proven on a real approved page, not only on a mock page.

Known residual risk expected even if this milestone succeeds:

- coverage may still be weak for complex custom widgets, login-protected pages, or non-Lever ATS families

What is intentionally not verified in this milestone:

- multi-site breadth
- automatic submission
- deep site-specific resilience across many layouts
- email-driven application entry

## 10. Kill Criteria

1. Lever-hosted real pages require too many unsafe guesses to complete supported fields.
2. The system cannot reach a trustworthy ready-to-submit state without per-page hacks that destroy the value of the wedge.
3. Real-page validation repeatedly fails basic field verification even after focused fixes.
4. The milestone only works on toy pages or internal mocks and does not generalize to one real approved Lever flow.
5. The user value remains weak because manual effort is not meaningfully reduced even on the narrow slice.

## 11. Milestone Slice

1. Milestone name: Live Lever page validation.
2. Hypothesis being tested: the existing truthful planning and guarded browser execution stack can complete safe supported steps on a real approved Lever-hosted application page for one user without fabricating data or submitting the application.
3. Files or modules expected to change:
   - `src/executor/browser-plan-runner.js`
   - `src/executor/field-discovery.js`
   - `src/executor/execute-plan-cli.js`
   - `src/planner/build-application-plan.js`
   - `src/evidence/evidence-store.js`
   - docs or policy files only if real-page proof exposes a product-rule gap
4. Validation command or proof activity: run the stored intake, planning, discovery, and execution flow against an approved live Lever page and inspect the saved evidence artifacts.
5. Expected artifact or evidence output: screenshots, field-discovery JSON, execution evidence records, and a checkpoint trail that ends at `ready_to_submit` or a clearly explained blocker.

## 12. Decision

Approved To Build