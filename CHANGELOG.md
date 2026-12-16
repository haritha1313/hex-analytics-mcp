# Changelog

## 1.2.0

- Fix: `get_project` said it accepted a title but only worked with an ID. It now resolves an exact title, and lists close matches when there is none.
- `list_projects` can search titles and descriptions and reads every page instead of only the newest 25.
- Errors now say what went wrong (missing or rejected token, no such project, rate limit) instead of "Request failed".

## 1.1.0

- New `run_project` tool: run the latest published version of an app, with optional inputs, and wait for it to finish.

## 1.0.0

- First release: `list_projects`, `get_project`, `list_project_runs`, `get_run_status`.
