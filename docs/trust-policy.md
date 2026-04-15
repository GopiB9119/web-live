# Trust, Scam, Spam, And Fraud Rules

## Policy Goal

The system must enforce `trusted jobs only` as a product rule, not as a prompt suggestion.

This policy defines the rules that must run before any application planning or browser automation begins.

## Decision Outcomes

Each job receives exactly one trust decision:

- `allow`: safe enough to continue automatically to match scoring
- `review`: ambiguous or incomplete, requires user review before proceeding
- `block`: do not continue

## Trust Evaluation Order

Run checks in this order:

1. Source authenticity
2. Domain and redirect validation
3. Recruiter and contact validation
4. Content risk checks
5. Workflow risk checks
6. Privacy and payment checks
7. Duplicate and spam checks

If a blocking rule triggers, stop immediately.

## Trusted Source Rules

### Allow by default only when one of these is true

1. The job is hosted on an official company careers domain.
2. The job is hosted on an approved ATS domain and clearly tied to a real employer.
3. The job comes from an explicitly allowlisted board and the apply target resolves to an official employer or approved ATS.

### Review when one of these is true

1. The company appears real but the host is not yet allowlisted.
2. The posting exists only on a board with incomplete company identity.
3. The job links through multiple redirects before landing on the application page.

### Block when one of these is true

1. The domain is newly seen and unrelated to the named employer.
2. The application route ends on an unknown form host.
3. The page uses shortened links or cloaked redirects that hide the final domain.
4. The domain is on a local blocklist.

## Domain Validation Rules

### Allow signals

1. HTTPS is present.
2. The base domain matches the company identity or a known ATS provider.
3. Redirect chain ends at a trusted destination.

### Review signals

1. Minor brand mismatch between posting source and final application host.
2. Missing clear employer branding on the application page.
3. Excessive tracking parameters with otherwise valid hosts.

### Block signals

1. No HTTPS.
2. Final domain differs from company or ATS identity with no clear explanation.
3. Final destination is a file-sharing site, generic form site, or messaging app landing page.
4. The page attempts executable or archive downloads before any legitimate application flow.

## Recruiter And Contact Rules

### Allow signals

1. Contact email uses the employer domain.
2. Contact is optional because the application occurs on an official careers flow.

### Review signals

1. Recruiter contact uses a generic business email domain but the rest of the job is credible.
2. Recruiter identity exists but is incomplete.

### Block signals

1. The candidate is asked to move immediately to Telegram, WhatsApp, Signal, Discord, or SMS-only contact before verifying the employer.
2. The contact email uses suspicious personal or disposable domains.
3. The recruiter refuses to use official company channels.
4. The conversation pressures the candidate to act urgently without verification.

## Content Risk Rules

### Review signals

1. Job description is extremely short.
2. Company name is vague or missing.
3. Responsibilities are generic and keyword stuffed.
4. Salary is shown without role clarity.

### Block signals

1. The posting promises unrealistic pay for low or unclear requirements.
2. The posting requests payment, deposits, training fees, processing fees, or equipment purchases.
3. The posting asks for bank credentials, OTPs, card details, tax credentials, or identity documents too early.
4. The posting asks the candidate to receive and forward money or packages.
5. The posting contains obvious impersonation or copied branding.

## Workflow Risk Rules

### Review signals

1. The apply flow leaves the employer site unexpectedly.
2. The form requests unusual information not typical for an early application.
3. The page has broken branding, inconsistent copy, or suspicious UI elements.

### Block signals

1. The application requires payment to continue.
2. The flow asks for government IDs, banking details, or sensitive personal records before interview-stage legitimacy is established.
3. The flow requires installing remote-access software or unknown applications.
4. The flow asks for hidden browser permissions unrelated to job application.

## Privacy And Data Protection Rules

### Allow signals

1. Only standard candidate fields are requested at the application stage.
2. Resume upload uses the original resume file only.

### Review signals

1. The site asks for optional data that is not present in the resume.
2. The site requests social links not available in the resume.

### Block signals

1. The site requires unnecessary financial or identity data at first contact.
2. The site tries to extract additional files from the machine.
3. The site requests credentials for unrelated services.

## Spam And Duplicate Rules

### Review signals

1. The same job appears across many boards with inconsistent details.
2. The same company posts near-identical roles with different compensation or contact channels.

### Block signals

1. The same suspicious posting appears repeatedly from unrelated domains.
2. The posting pattern indicates scraper spam, bait-and-switch, or duplicated fake jobs.

## Email-Originated Job Rules

These rules apply when a job, application update, or recruiter contact is discovered through email.

### Review signals

1. The email appears job-related but the sender domain is not clearly connected to the employer.
2. The email contains job links that redirect through multiple unrelated hosts.
3. The email references a job that is not yet linked to an existing application record.

### Block signals

1. The sender domain is suspicious, disposable, or unrelated to the named employer with no credible explanation.
2. The email pushes the user to urgent off-platform contact before domain verification.
3. The email includes suspicious attachments, executable downloads, or payment-related requests.
4. The email link destination fails the standard source and domain trust rules.

### Enforcement

1. Email content is an intake source, not a trust override.
2. Email-discovered jobs must pass the same normalization, trust, and audit path as web-discovered jobs.
3. No email-originated action may proceed directly to browser execution without a stored trust decision.

## Resume Truthfulness Rules

These rules prevent the system from becoming fraudulent itself.

1. The system may only use facts present in `Vamsi_banoth_resume.pdf`.
2. If the application asks for unsupported information, the output must be `manual input required`.
3. The system must not fabricate project names, dates, titles, links, compensation, certifications, or education details.
4. The system must upload the original resume file, not a modified variant, in MVP.

## Browser Execution Safety Rules

1. Never execute an application flow on a blocked job.
2. Never press final submit without explicit approval.
3. Verify URL, title, and target form state before sensitive actions.
4. Capture evidence before and after critical actions.
5. Re-resolve selectors after page transitions; do not rely on stale handles.

## Risk Scoring Model

Use a deterministic point model along with hard blocking rules.

Suggested severity weights:

- Critical violation: immediate `block`
- High-risk signal: +40
- Medium-risk signal: +20
- Low-risk signal: +10
- Strong trust signal: -20

Suggested thresholds:

- score <= 0 and no blocking rule: `allow`
- score 10 to 39: `review`
- score >= 40: `block`

Any critical violation overrides numeric scoring.

## Example Blocking Rules

Block immediately if any of the following are true:

1. The job asks for money.
2. The job asks for OTP, bank account, or card data.
3. The application host is unrelated to the employer and not an approved ATS.
4. The recruiter insists on off-platform messaging before verification.
5. The flow requests installation of suspicious software.
6. The system detects fake branding or impersonation.

## Example Review Rules

Require manual review if any of the following are true and no blocking rule fired:

1. The company is real but the source host is new.
2. The salary claim is unusually strong relative to the role details.
3. The job description lacks enough detail for confident evaluation.
4. The application asks for information not in the resume.
5. The redirect chain is unusually long.

## Example Allow Rules

Allow only if all of the following are true:

1. The source or final host is allowlisted.
2. The job clearly identifies a company and role.
3. No payment, identity, or off-platform coercion signals are present.
4. The application flow looks standard and verifiable.

## Manual Review Checklist

When a job lands in `review`, the operator should verify:

1. Does the final domain belong to the employer or a known ATS?
2. Is the recruiter identity credible?
3. Are compensation claims plausible?
4. Is the requested information normal for this application stage?
5. Does the job align with the resume strongly enough to be worth effort?

## Policy Enforcement Contract

The implementation must enforce these guardrails:

1. Trust evaluation happens before match scoring output is shown as actionable.
2. `block` stops the job permanently unless the policy is changed by code or allowlist update.
3. `review` requires explicit user approval before drafting or browser execution.
4. `allow` still requires final approval before submission.

## Logging Requirements

For each evaluated job, store:

1. Source URL and final resolved URL
2. Source and final domains
3. Decision outcome
4. Numeric risk score
5. Triggered rules
6. Human review note if overridden

## Final Policy Statement

The product definition is:

- Find jobs only from trusted sources.
- Reject scams, spam, and fraud deterministically.
- Use only resume-backed candidate facts.
- Fill carefully.
- Stop before submit.

If the system cannot prove a job is safe enough, it must not proceed automatically.