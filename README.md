# hex-analytics-mcp

A small MCP server over the [Hex public API](https://learn.hex.tech/docs/api-integrations/api/overview).
It lets an AI agent find projects in a Hex workspace and check their runs.

This is a demo repository. It is not made or supported by Hex.

## Install

```bash
npx -y github:haritha1313/hex-analytics-mcp
```

Set `HEX_API_TOKEN` to a Hex personal access token or workspace token.
Set `HEX_API_URL` only for a single-tenant or EU workspace (default `https://app.hex.tech/api/v1`).

## Tools

| Tool | What it does |
| --- | --- |
| `list_projects` | List projects, newest first |
| `get_project` | Get one project's details |
| `list_project_runs` | List a project's recent runs, optionally by status |
| `get_run_status` | Get one run's status |
| `run_project` | Run a published app and wait for the result |
| `get_last_successful_run` | When a project last ran without errors, and how many runs since |
