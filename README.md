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
