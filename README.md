# Agent Live Web (VS Code Default)

This repository is now configured for VS Code Copilot MCP as the default and primary mode.

## Setup
```powershell
cd "folder\of\your\choice"
npm install
npm run install:edge
```

## Default run mode (VS Code)
1. Open this workspace in VS Code.
2. Restart MCP server `playwright-edge` from the MCP panel.

The server config in `.vscode/mcp.json` is already pinned to VS Code owner:
- `PLAYWRIGHT_MCP_OWNER=vscode`
- persistent local Edge profile enabled
- no external CDP endpoint required

## Optional terminal start
```powershell
cd "folder\of\your\choice"
npm run mcp:edge
```

This command auto-claims `vscode` owner and uses persistent profile mode by default.

## Privacy defaults
- CLI file logging is disabled by default.
- CLI console telemetry logging is disabled by default.
- Local operator mode is enabled by default, and normal Playwright actions now auto-fallback to DOM strategy on failure.
- Download/screenshot/trace outputs are restricted to your workspace by default.
- To enable logs intentionally:
```powershell
$env:EDGE_LOG_TO_CONSOLE="true"
$env:EDGE_WRITE_LOG_FILE="true"
npm run agent:live-web
```

Optional overrides (only if you explicitly need them):
```powershell
$env:EDGE_DOM_FALLBACK_ON_FAILURE="false"
$env:EDGE_ALLOW_DOM_HTML_ADD="true"
$env:EDGE_RESTRICT_WRITE_TO_WORKSPACE="false"
```

## Validation
```powershell
npm run check
```
