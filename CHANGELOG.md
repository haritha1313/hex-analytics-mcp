# Changelog

## 1.3.1

- Fix: `get_last_successful_run` could return an older run when the Hex API listed runs out of order. Runs are now sorted newest first, so it agrees with `list_project_runs`, and the count of later runs is correct.

## 1.3.0

- New `get_last_successful_run` tool: when did a project last run without errors, and how many runs have happened since.
- `list_project_runs` takes a `status` filter, for example only `ERRORED` runs.

## 1.2.0

- Fix: `get_project` said it accepted a title but only worked with an ID. It now resolves an exact title, and lists close matches when there is none.
- `list_projects` can search titles and descriptions and reads every page instead of only the newest 25.
- Errors now say what went wrong (missing or rejected token, no such project, rate limit) instead of "Request failed".

## 1.1.0

- New `run_project` tool: run the latest published version of an app, with optional inputs, and wait for it to finish.

## 1.0.0

- First release: `list_projects`, `get_project`, `list_project_runs`, `get_run_status`.
