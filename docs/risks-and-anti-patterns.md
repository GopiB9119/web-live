# Risks And Anti-Patterns

## Goal Of This Document

This document explains the bad impacts, wrong impressions, wrong application behaviors, and design mistakes that this system must avoid.

It exists because job automation can easily become harmful even when the tooling appears technically successful.

## The Main Risk

The main risk is building a system that looks productive but behaves carelessly.

That kind of system might:
- apply fast
- fill many forms
- click through flows
- generate many drafts

but still produce poor outcomes.

## Bad Impacts To Avoid

### 1. Reputation damage

Bad job automation can make the candidate look:
- careless
- dishonest
- low-effort
- spammy
- desperate

That can reduce future opportunities even if the applications were technically submitted.

### 2. Fraud exposure

If the system does not enforce trust well, the candidate can be exposed to:
- fake recruiters
- data harvesting
- financial scams
- identity theft attempts

### 3. Opportunity dilution

If the system applies everywhere, the candidate spends effort across weak-fit jobs instead of focused good-fit roles.

### 4. Contradictory identity

If the agent gives inconsistent answers across forms, employers may see the candidate as unreliable.

### 5. Silent failure

The system may think it finished a task when:
- the field was not filled
- the file was not uploaded
- the page did not advance
- the success state never appeared

This is one of the most dangerous failure modes because it creates false confidence.

## Bad Impressions Employers Notice

Employers and recruiters can often detect low-quality automation indirectly.

Bad impressions include:

1. Generic answers that do not match the role.
2. Repeated applications to the same company.
3. Wrong or contradictory experience details.
4. Incomplete fields left in a strange state.
5. Missing or broken document uploads.
6. Applying to obviously irrelevant roles.
7. Strange timing patterns that look like spam.

The goal is not just to automate applications.
The goal is to avoid looking like a careless bot.

## Wrong Ways To Build This Product

### Anti-pattern 1: Mass auto-apply first

Why it is wrong:
- volume hides quality problems
- trust rules are not mature yet
- employer impression worsens quickly

### Anti-pattern 2: Single prompt controls everything

Why it is wrong:
- impossible to debug well
- easy to forget steps
- easy to hallucinate missing information

### Anti-pattern 3: Browser-first architecture

Why it is wrong:
- clicking before planning causes fragile behavior
- the browser is not the right place to decide policy

### Anti-pattern 4: Speed-first optimization

Why it is wrong:
- verification gets skipped
- risk detection weakens
- false success states increase

### Anti-pattern 5: Trust by brand name only

Why it is wrong:
- fake jobs often impersonate real brands
- the actual host and flow still need verification

### Anti-pattern 6: Allowing guessed answers

Why it is wrong:
- turns the system itself into a source of false information
- harms employer trust

### Anti-pattern 7: No checkpointing

Why it is wrong:
- interruptions cause duplicate or skipped actions
- the agent forgets progress

## Wrong Ways To Apply For Jobs

These are behavior-level mistakes the product must avoid.

1. Applying without checking the final domain.
2. Applying through suspicious redirects.
3. Using generic answers for every job.
4. Applying to roles far outside the candidate profile.
5. Submitting forms with unsupported or fabricated data.
6. Uploading a file without verifying that the site accepted it.
7. Applying multiple times to the same job due to duplicate listings.
8. Following email links directly without trust evaluation.
9. Continuing when the site asks for money or unusual sensitive information.

## Wrong Step Flows

### Wrong flow 1

Search -> click apply -> fill form -> submit

Why it is wrong:
- no trust check
- no match check
- no plan
- no audit

### Wrong flow 2

Email arrives -> open link -> upload resume -> continue

Why it is wrong:
- email is treated as trusted by default
- no domain verification

### Wrong flow 3

Question appears -> LLM guesses answer -> continue

Why it is wrong:
- violates truthfulness
- increases reputational risk

### Wrong flow 4

Click upload -> no visible error -> assume uploaded

Why it is wrong:
- absence of error is not proof of success

### Wrong flow 5

Agent loses context -> repeats previous step

Why it is wrong:
- can produce duplicate uploads, duplicate navigation, or duplicate submissions

## Correct Flow Shape

The correct flow is:

1. discover job
2. normalize job
3. verify source and domain
4. evaluate trust rules
5. evaluate fit
6. user review
7. build application plan
8. execute one verified browser step
9. save evidence and checkpoint
10. repeat carefully
11. stop before submit

## High-Risk Moments

The system should treat these moments as high-risk:

1. Domain changes
2. New tabs and popups
3. Resume uploads
4. Sensitive data requests
5. Final review pages
6. Submit buttons
7. Email-originated job links

These moments should trigger stricter verification and evidence capture.

## Process Mistakes Developers Must Avoid

1. Building connectors before defining policy.
2. Building browser flows before defining state transitions.
3. Logging too little to debug failures.
4. Allowing manual overrides without storing reasons.
5. Mixing user preferences with guessed data.
6. Treating partial success as full success.

## Product Decisions That Create Bad Outcomes

These design choices would push the product in the wrong direction:

1. Ranking number of applications above application quality.
2. Making warnings too easy to dismiss.
3. Hiding uncertainty from the user.
4. Letting suspicious sources continue with only cosmetic warnings.
5. Allowing email or browser shortcuts to bypass trust policy.

## Safety Response Rules

When something looks wrong, the system should not just continue carefully. It should change mode.

Required response:

1. pause the workflow
2. save a checkpoint
3. capture evidence
4. explain what looks wrong
5. wait for user review if needed

## Final Anti-Pattern Test

A simple test for any new feature is:

If this feature makes the system feel more like a spam bot and less like a careful personal assistant, it should not be implemented in that form.

That standard should be used before adding any new automation.