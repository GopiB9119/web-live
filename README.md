# Agent Live Web

Local Edge/Playwright MCP automation for developer live-web work. In a VS Code Copilot MCP workflow, this repo provides the browser side of the job: open pages, inspect live UI behavior, capture screenshots/traces, and keep a stable local browser session while you work on code in your normal editor tools.

## What problem this solves

This repo is meant for developers who need a reliable local browser operator while building or debugging web apps.

It is useful for:
- navigating live sites or local apps in Edge
- reproducing UI issues interactively
- running browser actions from MCP-aware tools
- keeping a stable signed-in browser context during iterative debugging
- saving screenshots, downloads, and traces under the current workspace

This repo does not expose a public SaaS API. It is a local operator tool.

## How to run from a clean checkout

```powershell
git clone <your-repo-url>
cd "<your-local-path>\Agent Works"
npm install
npm run install:edge
npm run check
```

No machine-specific path edits are required. The MCP launcher now resolves its runtime storage paths automatically from the current machine environment, so the same repo can be used on another Windows PC after install.

VS Code default flow:
1. Open the workspace in VS Code.
2. Restart MCP server `playwright-edge` from the MCP panel.

Optional terminal server start:
```powershell
npm run mcp:edge
```

## Why it uses a persistent browser profile

The default MCP launcher uses a persistent Edge profile so developer workflows stay stateful across runs.

That means:
- site logins can stay active between sessions
- auth-heavy apps do not require repeated login on every restart
- tabs and browser state are more stable during debugging
- the MCP tool behaves more like a real working browser, not a fresh disposable test run

If you want a less stateful run, you can start the MCP server in isolated mode:

```powershell
$env:PLAYWRIGHT_MCP_PERSIST_PROFILE="false"
npm run mcp:edge
```

## Security boundary

This project is intended for a trusted local operator on a local machine.

It is not designed as a public API because it does not provide:
- request authentication
- tenant isolation
- remote-user sandboxing
- rate limiting
- strict network isolation by default across every entrypoint

If you wrap this in FastAPI, Express, or any remote HTTP service, you must design a real security layer first. As written, it is local tooling, not a hardened multi-user service.

## Credentials, keys, and local storage

What I verified in this repo:
- no hardcoded API keys or tokens were found in the current checked-in files by repo-wide search
- `.env`, logs, browser profiles, and `node_modules` are ignored by git
- MCP artifact persistence is off by default for session/trace archives
- output files are restricted to the workspace by default
- the MCP config blocks common localhost and metadata endpoints by default in `.vscode/mcp.json`

Important caveat:
- persistent browser mode stores browser state on disk, including normal website cookies and session data inside the local Edge profile

So the accurate statement is:
- this repo does not intentionally commit or print secrets by default
- but persistent browser mode does retain browser session state locally, because that is how persistent profiles work

If you handle sensitive sites, use isolated mode, keep the machine trusted, and do not turn on verbose logging unless you actually need it.

## Known limitations

- Stateful profile: behavior can depend on existing cookies, tabs, and session history.
- Session locking: only one owner can safely control the shared profile at a time.
- Remote isolation: there is no safe multi-user boundary for exposing this directly over the network.
- Local file access: downloads, screenshots, traces, and browser profile storage are local-machine operations, so this should stay in trusted local use.

## Useful overrides

Useful MCP overrides:
```powershell
$env:PLAYWRIGHT_MCP_PERSIST_PROFILE="false"
$env:PLAYWRIGHT_MCP_SAVE_SESSION="true"
$env:PLAYWRIGHT_MCP_SAVE_TRACE="true"
$env:PLAYWRIGHT_MCP_BLOCK_SERVICE_WORKERS="true"
npm run mcp:edge
```

## Validation

```powershell
npm run check
```

Resume extraction:

```powershell
npm run profile:extract
```

Database initialization:

```powershell
npm run db:init
```

Store extracted profile in SQLite:

```powershell
npm run profile:store
```

Run extraction and store together:

```powershell
npm run profile:sync
```

Evaluate a job source and trust decision:

```powershell
npm run trust:evaluate -- --source-url https://jobs.example.com/role --company-name Example --title "Software Engineer" --description "Trusted job description text here"
```

Ingest a job into the local database, run trust checks, and score it against the latest stored profile:

```powershell
npm run job:intake -- --source-url https://jobs.example.com/role --company-name Example --title "Software Engineer" --description "Trusted job description text here"
```

Fetch a supported live job page and run the same intake pipeline automatically:

```powershell
npm run job:fetch -- --url https://jobs.lever.co/company/role
npm run job:fetch -- --url https://jobs.ashbyhq.com/company/job-id
npm run job:fetch -- --url https://job-boards.greenhouse.io/company/jobs/1234567
npm run job:fetch -- --url https://jobs.lever.co/company/role --refresh-existing true
```

Batch intake is also supported for multiple approved ATS URLs in one run:

```powershell
npm run job:fetch -- --url https://jobs.lever.co/company/role --url https://job-boards.greenhouse.io/company/jobs/1234567
npm run job:fetch -- --urls-file data/jobs/urls.txt
npm run job:fetch -- --urls-file data/jobs/urls.json --continue-on-error true
```

`urls.txt` can contain one URL per line and optional `#` comments. `urls.json` can contain a JSON array of URL strings or objects with `url`, `sourceUrl`, or `source_url`.

The `job:fetch` command also writes a stable alias in the job artifact folder:
- `latest-fetch.json`
- `latest-fetch-summary.txt`
- `latest-status.json`
- `latest-status-summary.txt`

Review queue commands:

```powershell
npm run review:jobs -- list
npm run review:jobs -- decide --job-id 1 --decision approve --notes "Looks relevant"
```

Build an application plan for an approved job:

```powershell
npm run plan:application -- --job-id 2 --fields full_name,email,phone,location,resume_file_path,professional_summary,linkedin_url
```

Store truthful non-resume application facts that official ATS forms ask often in `data/profile/application-preferences.json`. This repo now reads LinkedIn, notice period, latest company/title, country-specific work authorization, sponsorship answers, and country-specific salary expectations from that file. Account passwords are intentionally not stored there; if an official site requires account creation, set `JOB_AGENT_ACCOUNT_PASSWORD` in your shell before running the official ATS helper.

Prepare an official ATS job by discovering the live form first, planning only for fields that are actually present, and then optionally running ready or submit:

```powershell
npm run plan:official -- --job-id 113 --headless true
npm run plan:official -- --job-id 113 --headless false --submit true --confirm-submit true --pause-on-challenge true
```

If a discovered field uses `cover_letter`, the planner now generates a company-and-role-specific cover letter from the stored resume profile. Text cover letters are filled directly, and file-based cover letters are written as `.txt` attachments under `data/cover-letters/`.

Resolve a manual planner field with user-provided input:

```powershell
npm run plan:answer -- --job-id 2 --field linkedin_url --value https://linkedin.com/in/example
```

Inspect and advance execution for a stored application plan:

```powershell
npm run execute:plan -- show --job-id 4
npm run execute:plan -- ready --job-id 4 --headless true
npm run execute:plan -- ready --job-id 4 --headless true --json-only true
npm run execute:plan -- ready --job-id 4 --headless true --artifacts-only true
npm run execute:plan -- submit --job-id 4 --headless false --confirm-submit true
npm run execute:plan -- submit --job-id 4 --headless false --confirm-submit true --pause-on-challenge true
npm run execute:plan -- discover --job-id 4 --headless true
npm run execute:plan -- run --job-id 4 --headless false
npm run execute:plan -- inspect --job-id 4 --headless true
npm run execute:plan -- start --job-id 4
npm run execute:plan -- complete --job-id 4 --action-id 12 --current-url https://jobs.example.com/apply --note "Verified field value"
```

The `ready` command also writes stable aliases in the job artifact folder:
- `latest-ready.json`
- `latest-ready.png`
- `latest-status.json`
- `latest-status-summary.txt`

The `submit` command is irreversible. It replays safe steps to the review gate, clicks the live submit button, updates workflow state to `submitted`, and requires `--confirm-submit true`. If the site presents a CAPTCHA or similar human-verification gate after the submit click, rerun with `--pause-on-challenge true` so the command keeps the opened browser alive while you solve the challenge and, if needed, click Submit manually. The command now keeps polling for either a real confirmation or Lever's verification-error banner instead of failing immediately.

Optional `ready` output filters:
- `--json-only true`: return a concise live readiness summary.
- `--artifacts-only true`: return only the readiness verdict plus alias/evidence paths.

When field matching fails during execution, saved evidence now includes an `execution-match-diagnostics` JSON artifact with ranked candidate fields plus compact `whyNotMatched` reason summaries for debugging.

## Planning docs

- Current active brief: [docs/build-brief-live-lever-validation.md](docs/build-brief-live-lever-validation.md)
- Current pre-build gate: [docs/milestone-gate-live-lever-validation.md](docs/milestone-gate-live-lever-validation.md)
- Start here before major product or architecture changes: [docs/owner-operating-system.md](docs/owner-operating-system.md)
- Use this before major implementation: [docs/build-brief-template.md](docs/build-brief-template.md)
- Use this when checking scope drift: [docs/roadmap-ruthless-audit.md](docs/roadmap-ruthless-audit.md)
- Use this before calling a milestone done: [docs/milestone-gate-checklist.md](docs/milestone-gate-checklist.md)
- [docs/mvp-requirements.md](docs/mvp-requirements.md)
- [docs/system-architecture.md](docs/system-architecture.md)
- [docs/build-roadmap.md](docs/build-roadmap.md)
- [docs/trust-policy.md](docs/trust-policy.md)
- [docs/owner-operating-system.md](docs/owner-operating-system.md)
- [docs/build-brief-template.md](docs/build-brief-template.md)
- [docs/roadmap-ruthless-audit.md](docs/roadmap-ruthless-audit.md)
- [docs/milestone-gate-checklist.md](docs/milestone-gate-checklist.md)
- [docs/product-handbook.md](docs/product-handbook.md)
- [docs/personal-agent-charter.md](docs/personal-agent-charter.md)
- [docs/engineering-playbook.md](docs/engineering-playbook.md)
- [docs/risks-and-anti-patterns.md](docs/risks-and-anti-patterns.md)
- [docs/feature-backlog.md](docs/feature-backlog.md)
#   r e s u m e - a g e n t  
 