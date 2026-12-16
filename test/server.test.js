import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { test } from "node:test"

function call(messages) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["bin/hex-analytics-mcp.js"], { env: { ...process.env, HEX_API_TOKEN: "" } })
    let out = ""
    child.stdout.on("data", (d) => {
      out += d
      if (out.trim().split("\n").length >= messages.length) {
        child.kill()
        resolve(out.trim().split("\n").map((l) => JSON.parse(l)))
      }
    })
    for (const m of messages) child.stdin.write(`${JSON.stringify(m)}\n`)
  })
}

test("lists its tools", async () => {
  const [init, list] = await call([
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
  ])
  assert.equal(init.result.serverInfo.name, "hex-analytics")
  assert.ok(list.result.tools.some((t) => t.name === "list_projects"))
  assert.ok(list.result.tools.some((t) => t.name === "run_project"))
  assert.ok(list.result.tools.some((t) => t.name === "get_last_successful_run"))
})
