import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { promisify } from "node:util";

test("a partial seed can resume and a completed seed skips all fixtures", async (t) => {
  const records = new Map([["first-key", []], ["second-key", []]]);
  let failOnce = true;
  const server = createServer(async (req, res) => {
    const key = req.headers["x-api-key"];
    const reply = (body, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.url === "/registry/status") return reply({ network: "testnet" });
    if (!records.has(key)) return reply({}, 403);
    if (req.url === "/publishers/me") return reply({ walletAddress: key + "-wallet" });
    if (req.url === "/publishers/me/resources") return reply(records.get(key));
    if (req.url !== "/resources" || req.method !== "POST") return reply({}, 404);
    if (!req.headers["idempotency-key"]) return reply({}, 400);
    if (key === "second-key" && failOnce) {
      failOnce = false;
      return reply({}, 503);
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const created = { ...JSON.parse(body), id: String(records.get(key).length + 1), listed: false };
    records.get(key).push(created);
    return reply(created, 201);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const run = () => promisify(execFile)(process.execPath, ["scripts/05-seed-catalog.js"], {
    env: {
      BACKEND_URL: "http://127.0.0.1:" + server.address().port,
      PUBLISHER1_PUBLIC: "first-key-wallet",
      PUBLISHER2_PUBLIC: "second-key-wallet",
      PUBLISHER1_API_KEY: "first-key",
      PUBLISHER2_API_KEY: "second-key",
    },
  });

  await assert.rejects(run, { code: 1 });
  assert.equal(records.get("first-key").length, 1);
  records.get("first-key")[0].listed = true;

  const resumed = await run();
  assert.equal((resumed.stdout.match(/^Created /gm) ?? []).length, 2);
  assert.equal((resumed.stdout.match(/^Skipped /gm) ?? []).length, 1);
  assert.equal(records.get("first-key")[0].listed, true);

  const repeated = await run();
  assert.doesNotMatch(repeated.stdout, /^Created /m);
  assert.equal((repeated.stdout.match(/^Skipped /gm) ?? []).length, 3);
  assert.equal(records.get("first-key").length + records.get("second-key").length, 3);
});
