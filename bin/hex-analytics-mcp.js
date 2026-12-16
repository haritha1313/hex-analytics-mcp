#!/usr/bin/env node
// Hex Analytics MCP server over stdio (newline-delimited JSON-RPC 2.0). No dependencies.
import { createInterface } from "node:readline"

import { getLastSuccessfulRun, getProject, getRunStatus, HexError, listProjectRuns, listProjects, runProject } from "../src/hex.js"
import { VERSION } from "../src/version.js"

const TOOLS = [
  {
    name: "list_projects",
    description: "List or search projects in the Hex workspace, most recently edited first. Reads every page, so search finds older projects too.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Words to find in the project title or description, case-insensitive." },
        limit: { type: "number", description: "How many projects to return. Defaults to 25." },
      },
    },
    run: listProjects,
  },
  {
    name: "get_project",
    description: "Get one Hex project's details: owner, status, categories, and when it was last edited and published.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The project's ID or title." },
      },
      required: ["projectId"],
    },
    run: getProject,
  },
  {
    name: "list_project_runs",
    description: "List recent runs of a Hex project (API, scheduled, and publish runs), newest first.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The project's ID or exact title." },
        limit: { type: "number", description: "How many runs to return. Defaults to 10." },
        status: {
          type: "string",
          description: "Only return runs with this status: PENDING, RUNNING, COMPLETED, ERRORED, KILLED, or UNABLE_TO_ALLOCATE_KERNEL.",
        },
      },
      required: ["projectId"],
    },
    run: listProjectRuns,
  },
  {
    name: "get_last_successful_run",
    description:
      "Find the most recent run of a Hex project that completed successfully, and how many runs have happened since then. Use it to check when a report last refreshed cleanly.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The project's ID or exact title." },
      },
      required: ["projectId"],
    },
    run: getLastSuccessfulRun,
  },
  {
    name: "get_run_status",
    description: "Get the status of one Hex project run.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string" },
        runId: { type: "string" },
      },
      required: ["projectId", "runId"],
    },
    run: getRunStatus,
  },
  {
    name: "run_project",
    description:
      "Run the latest published version of a Hex project (app) and optionally wait for it to finish. Returns the run ID, status, and run URL. Hex allows 20 runs a minute and 60 an hour per project.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "The project's ID or exact title." },
        inputParams: { type: "object", description: "Input values by input name. Leave out to use the app's defaults." },
        waitSeconds: { type: "number", description: "Wait up to this many seconds (max 120) for the run to finish. Defaults to 0." },
      },
      required: ["projectId"],
    },
    run: runProject,
  },
]

function reply(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`)
}

function fail(id, code, message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } })}\n`)
}

async function handle(message) {
  const { id, method, params = {} } = message
  if (id === undefined) return // a notification
  switch (method) {
    case "initialize":
      return reply(id, {
        protocolVersion: params.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "hex-analytics", version: VERSION },
        instructions: "Tools for the Hex workspace that HEX_API_TOKEN belongs to.",
      })
    case "ping":
      return reply(id, {})
    case "tools/list":
      return reply(id, { tools: TOOLS.map(({ run, ...tool }) => tool) })
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name)
      if (tool == null) return fail(id, -32602, `Unknown tool ${params.name}.`)
      try {
        const result = await tool.run(params.arguments ?? {})
        return reply(id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] })
      } catch (error) {
        const code = error instanceof HexError ? error.code : "internal_error"
        return reply(id, {
          isError: true,
          content: [{ type: "text", text: JSON.stringify({ error: { code, message: error.message } }) }],
        })
      }
    }
    default:
      return fail(id, -32601, `Method ${method} not found.`)
  }
}

const lines = createInterface({ input: process.stdin })
lines.on("line", (line) => {
  if (line.trim() === "") return
  let message
  try {
    message = JSON.parse(line)
  } catch {
    return fail(null, -32700, "Parse error.")
  }
  handle(message)
})
