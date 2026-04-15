# Project Guidelines

## Product Governance
- Start substantial product or architecture work from [docs/owner-operating-system.md](../docs/owner-operating-system.md), not from feature lists.
- Before major implementation, create or update a brief from [docs/build-brief-template.md](../docs/build-brief-template.md).
- Do not optimize for feature count, demo flash, or fake completeness. Optimize for user value, proof, coherence, and trust.
- Before major implementation, make sure these are explicit: target user, painful problem, core promise, constraints, non-goals, trust model, success signal, and definition of done.
- If those are weak or missing, stop coding and repair the product brief, rules, or milestones first.
- Flag incoherent plans, weak product logic, architecture drift, and anything that looks impressive but does not prove value.
- Prefer narrow end-to-end slices over broad partially working systems.
- Use [docs/milestone-gate-checklist.md](../docs/milestone-gate-checklist.md) before declaring a milestone done.
- Use [docs/roadmap-ruthless-audit.md](../docs/roadmap-ruthless-audit.md) when considering scope expansion or new epics.

## Architecture
- Follow [docs/system-architecture.md](../docs/system-architecture.md), [docs/trust-policy.md](../docs/trust-policy.md), [docs/engineering-playbook.md](../docs/engineering-playbook.md), and [docs/owner-operating-system.md](../docs/owner-operating-system.md).
- Keep the repo local-first and modular. Deterministic trust and workflow rules come before automation.
- Browser execution is downstream infrastructure. It must never bypass trust checks, review, planning, checkpoints, or evidence capture.
- Resume truthfulness, explicit approval gates, and checkpointed execution are invariants.

## Build And Validation
- Use `npm run check` after relevant changes.
- For planner or browser execution work, prefer validating against a safe mock flow or controlled real page instead of stopping at static analysis.
- Final answers should state proof of what worked, what was not verified, and the remaining risk.

## Conventions
- Update docs when product rules, milestones, or architecture standards change.
- The agent should not set the product standard. The repo rules and docs set the standard.