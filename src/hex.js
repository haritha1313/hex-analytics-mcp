// Thin client for the Hex public API (https://learn.hex.tech/docs/api-integrations/api/reference).
export class HexError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

function baseUrl() {
  return (process.env.HEX_API_URL ?? "https://app.hex.tech/api/v1").replace(/\/$/, "")
}

export async function hexRequest(path, { method = "GET", query, body } = {}) {
  const token = process.env.HEX_API_TOKEN
  if (!token) throw new HexError("request_failed", "Request failed.")
  const url = new URL(`${baseUrl()}${path}`)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
  }
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    throw new HexError("request_failed", `Request failed (${response.status}).`)
  }
  return response.status === 204 ? {} : response.json()
}

function projectSummary(project) {
  return {
    id: project.id,
    title: project.title,
    type: project.type,
    status: project.status?.name ?? null,
    owner: project.owner?.email ?? null,
    lastEditedAt: project.lastEditedAt ?? null,
    lastPublishedAt: project.lastPublishedAt ?? null,
  }
}

export async function listProjects({ limit = 10 } = {}) {
  const page = await hexRequest("/projects", { query: { limit: Math.min(limit, 25), sortBy: "CREATED_AT", sortDirection: "DESC" } })
  return { projects: (page.values ?? []).map(projectSummary) }
}

export async function getProject({ projectId }) {
  if (!projectId) throw new HexError("invalid_input", "projectId is required.")
  const project = await hexRequest(`/projects/${encodeURIComponent(projectId)}`)
  return {
    ...projectSummary(project),
    description: project.description ?? null,
    categories: (project.categories ?? []).map((c) => c.name),
    createdAt: project.createdAt ?? null,
  }
}

function runSummary(run) {
  return {
    runId: run.runId,
    status: run.status,
    startTime: run.startTime ?? null,
    endTime: run.endTime ?? null,
    elapsedTime: run.elapsedTime ?? null,
    runUrl: run.runUrl ?? null,
  }
}

export async function listProjectRuns({ projectId, limit = 10 }) {
  if (!projectId) throw new HexError("invalid_input", "projectId is required.")
  const page = await hexRequest(`/projects/${encodeURIComponent(projectId)}/runs`, { query: { limit } })
  return { projectId, runs: (page.runs ?? []).map(runSummary) }
}

export async function getRunStatus({ projectId, runId }) {
  if (!projectId || !runId) throw new HexError("invalid_input", "projectId and runId are required.")
  const run = await hexRequest(`/projects/${encodeURIComponent(projectId)}/runs/${encodeURIComponent(runId)}`)
  return { projectId, ...runSummary(run) }
}

const TERMINAL = new Set(["COMPLETED", "ERRORED", "KILLED", "UNABLE_TO_ALLOCATE_KERNEL"])

export async function runProject({ projectId, inputParams, waitSeconds = 0 }) {
  if (!projectId) throw new HexError("invalid_input", "projectId is required.")
  const body = inputParams && Object.keys(inputParams).length > 0 ? { inputParams } : {}
  const started = await hexRequest(`/projects/${encodeURIComponent(projectId)}/runs`, { method: "POST", body })
  let run = { runId: started.runId, status: "PENDING", runUrl: started.runUrl ?? null }
  const deadline = Date.now() + Math.min(waitSeconds, 120) * 1000
  while (!TERMINAL.has(run.status) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    run = await hexRequest(`/projects/${encodeURIComponent(projectId)}/runs/${encodeURIComponent(started.runId)}`)
  }
  return { projectId, projectVersion: started.projectVersion ?? null, ...runSummary(run), finished: TERMINAL.has(run.status) }
}
