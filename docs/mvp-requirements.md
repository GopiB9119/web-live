# Resume Job Agent MVP Requirements

## Document Intent

This document defines the MVP requirements for a trusted, resume-based job application agent.

Source constraint:
- The candidate source of truth is `Vamsi_banoth_resume.pdf`.
- The MVP must use the resume data exactly as provided.
- The MVP must not rewrite, enrich, or invent candidate facts.
- If a job application requires information that is not present in the resume, the system must stop and ask the user for manual input.

## Product Goal

Build a local, trusted job application copilot that:
- Finds jobs from approved sources.
- Rejects suspicious, spammy, or fraudulent opportunities.
- Matches jobs against the candidate profile extracted from the resume.
- Prepares application drafts using only resume-backed data.
- Autofills approved forms carefully, one step at a time.
- Never submits an application without explicit human approval.

## Candidate Snapshot From Resume Only

### Identity

- Name: MR. VAMSI BANOTH
- Location: Hyderabad, Telangana, India
- Email: vamsib298@gmail.com
- Mobile: +91-9390693988

### Professional Summary

- Software Engineer with 2 years of experience in full-stack development (frontend and backend).
- Skilled in designing, developing, and maintaining modern web and mobile applications.
- Strong foundation in Java, Spring Boot, Python, React, Angular, Kotlin, and Flutter.
- Adept in building scalable systems, integrating AI-powered features, and collaborating in agile teams.

### Technical Skills

- Languages and frameworks: Java and Spring Boot, Python, React (TypeScript), Angular, Kotlin (Jetpack Compose), Flutter
- Cloud and APIs: Azure, REST APIs
- Core concepts: Object-Oriented Programming, Data Structures and Algorithms
- Collaboration and leadership: GitHub, Team Building, Mentoring
- Tools: IntelliJ IDEA, Eclipse, VS Code, Android Studio

### Education

- B.Tech in Information Technology (IT)
- Malla Reddy Institute of Engineering and Technology, Hyderabad, India
- Year: 2023

### Experience

1. Co-Founder and CEO, DutyPe [2025 - Present]
   Hyperlocal job platform connecting blue-collar workers and employers.
2. Software Engineer (Founding Engineer), TheAdsutra [May 2025 - Present]
   Full-stack applications with Java Spring Boot, React, and TypeScript.
3. Software Engineer, Aignit [Sept 2024 - May 2025]
   Python backend, Angular frontend, AI model integration, responsive web applications.
4. Software Developer, NearBuzz [Dec 2023 - Sept 2024]
   Android, Flutter, API-based apps, dual video recording app, unit-test focus.

## Problem Statement

The user wants an agent that can help with online job applications without behaving like an uncontrolled auto-apply bot.

The core problems to solve are:
- Most generic job bots do not distinguish trusted jobs from scams.
- LLM-driven workflows lose context when they try to search, evaluate, draft, fill, and submit in one pass.
- Application workflows often ask for information not present in the resume.
- Blind automation increases fraud risk and can harm the candidate's reputation.

## MVP Scope

The MVP covers four major capabilities:

1. Resume-backed candidate profile extraction
2. Trusted job discovery and screening
3. Resume-safe application drafting
4. Guarded browser autofill without auto-submit

Email ingestion is not part of MVP scope, but it is a required later-phase capability for the full system. It must be designed now so the architecture can absorb it cleanly after the core workflow is stable.

## Explicit Non-Goals

The MVP will not:
- Rewrite the resume content
- Generate new achievements, skills, dates, or claims
- Auto-submit applications without approval
- Apply on unknown or untrusted domains
- Message recruiters automatically
- Upload extra documents that are not explicitly approved by the user
- Answer application questions with guessed or fabricated information

Important clarification:
- Delaying email ingestion is a sequencing choice, not a product rejection. Email ingestion remains part of the final intended system.

## Primary Users

### Primary user

- The candidate represented by `Vamsi_banoth_resume.pdf`

### Operator

- The same user, acting as the reviewer and approver for risky or high-impact actions

## User Stories

1. As the candidate, I want the system to use my existing resume exactly as-is so that applications stay truthful.
2. As the candidate, I want the system to search only trusted job sources so that I avoid scams and spam.
3. As the candidate, I want each job to be scored against my resume so that I focus only on relevant openings.
4. As the candidate, I want the system to explain why a job is trusted, risky, or rejected.
5. As the candidate, I want application answers to reuse only facts already present in my resume.
6. As the candidate, I want the browser agent to fill forms carefully, step by step, and stop before submission.
7. As the candidate, I want evidence and logs for every action so that I can review what happened.

## Functional Requirements

### FR-1 Resume Source Lock

- The system must treat `Vamsi_banoth_resume.pdf` as the canonical profile input.
- The system must extract structured candidate data from the PDF.
- The system must preserve the original resume file for upload workflows.
- The system must maintain a field-level provenance link from each extracted value back to the resume source.

### FR-2 Candidate Profile Representation

- The system must create a structured candidate profile containing only resume-backed facts.
- The profile must include contact details, summary, skills, education, and experience entries found in the resume.
- Fields not present in the resume must remain null, unknown, or manually supplied later.

### FR-3 Trusted Source Discovery

- The system must ingest jobs only from approved source types.
- Approved source types for MVP:
  - Official company career pages
  - Approved applicant tracking system domains connected to real employers
  - Explicitly allowlisted job boards
- The system must attach source metadata to every job record.

### FR-4 Job Normalization

- The system must normalize job postings into a consistent structure.
- Minimum normalized fields:
  - Job title
  - Company name
  - Source URL
  - Source domain
  - Location
  - Employment type if present
  - Description text
  - Posted date if present
  - Application path type

### FR-5 Trust, Scam, and Spam Screening

- The system must run deterministic trust checks before any application planning.
- The system must classify each job into one of three outcomes:
  - `allow`
  - `review`
  - `block`
- The system must store the exact rules that triggered the decision.
- A blocked job must never proceed to drafting or browser execution.

### FR-6 Resume-Based Match Scoring

- The system must score a job against resume-backed evidence only.
- The score must consider:
  - Skill overlap
  - Role alignment with prior experience
  - Technology overlap
  - Seniority fit based on resume claim of 2 years experience
  - Product domain relevance if explicitly supported by experience
- The system must explain the score in natural language.

### FR-7 Review Queue

- The system must present a shortlist of jobs with:
  - Trust decision
  - Match score
  - Risk explanations
  - Missing-information warnings
- The user must be able to approve, reject, or defer each job.

### FR-8 Application Drafting

- For approved jobs, the system must prepare application materials using only resume-backed data.
- The MVP may generate:
  - Short profile summary variants derived from the resume summary
  - Structured skill highlights using resume skills
  - Application answers composed only from experience and skills present in the resume
- If a question cannot be answered from the resume, the system must produce `manual input required` instead of guessing.

### FR-9 Resume Handling

- The system must upload the original `Vamsi_banoth_resume.pdf` file when a resume upload is needed.
- The MVP must not create a modified or tailored resume file.

### FR-10 Guarded Browser Autofill

- The system must use the existing Playwright Edge MCP runtime for browser actions.
- Browser automation must proceed one application step at a time.
- The system must verify page state after every major interaction.
- The system must pause before any irreversible action.

### FR-11 Human Approval Gates

- The system must require explicit approval before:
  - Submitting any application
  - Sending any recruiter message
  - Uploading any non-resume document
  - Answering any question not fully backed by the resume

### FR-12 Audit and Evidence

- The system must log:
  - Job URL and source domain
  - Trust decision and triggered rules
  - Match score and rationale
  - Drafted answers
  - Browser actions
  - Screenshots or checkpoints for critical steps

## Non-Functional Requirements

### NFR-1 Local-First Operation

- Candidate data and decision logs should stay local by default.
- The browser operator must remain a local trusted tool.

### NFR-2 Deterministic Safety

- Trust decisions must not depend on chat memory alone.
- The trust layer must use deterministic policy rules before any LLM reasoning is applied.

### NFR-3 Checkpointed Workflow

- Each application workflow must be resumable from saved state.
- The system must not rely on one long conversation to remember progress.

### NFR-4 Explainability

- Every trust and match decision must be explainable to the user.
- Every skipped or blocked step must include a reason.

### NFR-5 Minimal Data Fabrication Risk

- The system must bias toward `manual input required` rather than fabrication.

### NFR-6 Stable Browser Execution

- The browser layer must preserve existing owner-lock, blocked-origin, and local-session protections already present in this repo.

## Workflow Definition

The MVP workflow is:

1. Load the resume source.
2. Extract and persist structured candidate facts.
3. Ingest jobs from approved sources.
4. Normalize job records.
5. Run trust and fraud screening.
6. Score jobs for fit.
7. Show shortlist for approval.
8. Generate resume-safe drafts.
9. Execute guarded autofill in the browser.
10. Pause before submission.

## Acceptance Criteria

The MVP is complete when:

1. The system can extract a structured profile from `Vamsi_banoth_resume.pdf` without altering resume content.
2. The system can ingest jobs from an allowlist of trusted sources and reject blocked sources.
3. Each job receives a stored trust decision and match score with reasons.
4. The system can generate application-ready answers using only resume-backed information.
5. The system clearly marks unanswered questions as requiring manual input.
6. The system can autofill approved forms in the existing browser runtime.
7. The system stops before final submission and requires user confirmation.
8. The system produces auditable logs for trust, scoring, and browser execution.

## Open Inputs Not Present In Resume

The following fields are not visible in the resume text and therefore must not be assumed in MVP seed data:

- Preferred job titles beyond what can be inferred from existing roles
- Desired salary
- Preferred work mode
- Preferred locations beyond current location
- Notice period
- Work authorization and visa information
- LinkedIn, GitHub, portfolio, or personal website URLs

These fields can be added later only through explicit user input.