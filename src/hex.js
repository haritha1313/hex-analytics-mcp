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
  if (!token) throw new HexError("missing_token", "HEX_API_TOKEN is not set. Create a token in Hex under Settings > API keys and set it in the environment.")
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
    let detail = ""
    try {
      detail = (await response.json()).reason ?? ""
    } catch {}
    const hints = {
      401: "The token was rejected. Check HEX_API_TOKEN and that it has not expired.",
      403: "The token's user cannot see this project, or the endpoint needs a workspace token.",
      404: "No project or run with that ID. Use list_projects (with search) to find the project's ID.",
      429: "Hex rate limit reached. Wait a minute before trying again.",
    }
    throw new HexError(`http_${response.status}`, [hints[response.status] ?? `Hex returned ${response.status}.`, detail].filter(Boolean).join(" "))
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

async function allProjects() {
  const projects = []
  let after
  do {
    const page = await hexRequest("/projects", { query: { limit: 100, after, sortBy: "LAST_EDITED_AT", sortDirection: "DESC" } })
    projects.push(...(page.values ?? []))
    after = page.pagination?.after ?? null
  } while (after && projects.length < 1000)
  return projects
}

export async function listProjects({ search, limit = 25 } = {}) {
  const needle = search?.trim().toLowerCase()
  const matches = (await allProjects()).filter(
    (p) => !needle || p.title?.toLowerCase().includes(needle) || p.description?.toLowerCase().includes(needle),
  )
  return { total: matches.length, projects: matches.slice(0, limit).map(projectSummary) }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function resolveProjectId(projectIdOrTitle) {
  if (UUID.test(projectIdOrTitle)) return projectIdOrTitle
  const wanted = projectIdOrTitle.trim().toLowerCase()
  const projects = await allProjects()
  const exact = projects.filter((p) => p.title?.trim().toLowerCase() === wanted)
  if (exact.length === 1) return exact[0].id
  if (exact.length > 1) {
    throw new HexError("ambiguous_title", `${exact.length} projects are titled "${projectIdOrTitle}": ${exact.map((p) => p.id).join(", ")}. Pass one ID.`)
  }
  const close = projects.filter((p) => p.title?.toLowerCase().includes(wanted)).slice(0, 5)
  throw new HexError(
    "project_not_found",
    `No project titled "${projectIdOrTitle}".` + (close.length ? ` Close matches: ${close.map((p) => `${p.title} (${p.id})`).join("; ")}.` : ""),
  )
}

export async function getProject({ projectId }) {
  if (!projectId) throw new HexError("invalid_input", "projectId is required.")
  const project = await hexRequest(`/projects/${encodeURIComponent(await resolveProjectId(projectId))}`)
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

const RUN_STATUSES = ["PENDING", "RUNNING", "COMPLETED", "ERRORED", "KILLED", "UNABLE_TO_ALLOCATE_KERNEL"]

// Newest first. The Hex API does not promise an order, so both run tools sort the same way.
function runTime(r) {
  const t = Date.parse(r.startTime ?? r.endTime ?? "")
  return Number.isNaN(t) ? -Infinity : t
}

async function recentRuns(id) {
  const page = await hexRequest(`/projects/${encodeURIComponent(id)}/runs`, { query: { limit: 100 } })
  return (page.runs ?? []).map(runSummary).sort((a, b) => runTime(b) - runTime(a))
}

export async function listProjectRuns({ projectId, limit = 10, status }) {
  if (!projectId) throw new HexError("invalid_input", "projectId is required.")
  const wanted = status?.toUpperCase()
  if (wanted && !RUN_STATUSES.includes(wanted)) {
    throw new HexError("invalid_input", `status must be one of ${RUN_STATUSES.join(", ")}.`)
  }
  const id = await resolveProjectId(projectId)
  const runs = (await recentRuns(id)).filter((r) => !wanted || r.status === wanted)
  return { projectId: id, status: wanted ?? null, runs: runs.slice(0, limit) }
}

export async function getLastSuccessfulRun({ projectId }) {
  if (!projectId) throw new HexError("invalid_input", "projectId is required.")
  const id = await resolveProjectId(projectId)
  const runs = await recentRuns(id)
  const last = runs.find((r) => r.status === "COMPLETED") ?? null
  return {
    projectId: id,
    lastSuccessfulRun: last,
    runsSinceLastSuccess: last ? runs.indexOf(last) : runs.length,
    message: last ? null : "No completed run in the last 100 runs of this project.",
  }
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
  projectId = await resolveProjectId(projectId)
  const started = await hexRequest(`/projects/${encodeURIComponent(projectId)}/runs`, { method: "POST", body })
  let run = { runId: started.runId, status: "PENDING", runUrl: started.runUrl ?? null }
  const deadline = Date.now() + Math.min(waitSeconds, 120) * 1000
  while (!TERMINAL.has(run.status) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    run = await hexRequest(`/projects/${encodeURIComponent(projectId)}/runs/${encodeURIComponent(started.runId)}`)
  }
  return { projectId, projectVersion: started.projectVersion ?? null, ...runSummary(run), finished: TERMINAL.has(run.status) }
}
