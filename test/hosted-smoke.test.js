import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { promisify } from "node:util";
import { runHostedSmoke } from "../scripts/hosted-smoke.js";

const CONTRACT = "C" + "A".repeat(55);

async function fixture(t, handler) {
  const server = createServer(handler);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function deployment(t, { title = "Remitpulse", network = "testnet", contractId = CONTRACT, cors, hang, debugStatus = 404 } = {}) {
  const frontendUrl = await fixture(t, (_req, res) => res.end(`<title>${title}</title>`));
  const backendUrl = await fixture(t, (req, res) => {
    if (hang) return;
    if (req.url === "/debug/db") {
      res.statusCode = debugStatus;
      if (debugStatus === 302) res.setHeader("Location", "/not-found");
      return res.end("fixture response");
    }
    if (req.url !== "/registry/status") {
      res.statusCode = 404;
      return res.end();
    }
    const allow = cors === undefined ? frontendUrl : cors;
    if (allow) res.setHeader("Access-Control-Allow-Origin", allow);
    res.end(JSON.stringify({ network, contractId }));
  });
  return { frontendUrl, backendUrl, contractId: CONTRACT };
}

const failures = (results) => results.filter((r) => !r.ok).map((r) => `${r.name}: ${r.detail}`).join("\n");

test("passes a healthy deployment", async (t) => {
  assert.equal(failures(await runHostedSmoke(await deployment(t))), "");
});

for (const [label, options, expected] of [
  ["a public database debug route", { debugStatus: 200 }, /expected HTTP 404, received HTTP 200/],
  ["a redirected database debug route", { debugStatus: 302 }, /expected HTTP 404, received HTTP 302/],
  ["wrong page", { title: "Old app" }, /title does not say Remitpulse/],
  ["wrong network", { network: "mainnet" }, /expected "testnet"/],
  ["wrong contract", { contractId: "C" + "B".repeat(55) }, /update the backend settings/],
  ["missing CORS header", { cors: null }, /is missing/],
  ["wrong CORS origin", { cors: "https://other.example" }, /check ALLOWED_ORIGINS/],
]) {
  test(`fails on ${label}`, async (t) => {
    assert.match(failures(await runHostedSmoke(await deployment(t, options))), expected);
  });
}

test("checks a mainnet deployment when asked", async (t) => {
  const inputs = await deployment(t, { network: "mainnet" });
  assert.equal(failures(await runHostedSmoke({ ...inputs, network: "mainnet" })), "");
  const testnet = await deployment(t);
  assert.match(failures(await runHostedSmoke({ ...testnet, network: "mainnet" })), /expected "mainnet"/);
});

test("reports a timeout", async (t) => {
  const inputs = await deployment(t, { hang: true });
  assert.match(failures(await runHostedSmoke(inputs, { timeoutMs: 200 })), /within 200 ms/);
});

test("rejects missing inputs", async () => {
  await assert.rejects(runHostedSmoke({}), /set FRONTEND_URL/);
});

test("command exits nonzero on a mismatch", async (t) => {
  const inputs = await deployment(t, { network: "mainnet" });
  await assert.rejects(
    promisify(execFile)(process.execPath, ["scripts/hosted-smoke.js"], {
      env: {
        FRONTEND_URL: inputs.frontendUrl,
        BACKEND_URL: inputs.backendUrl,
        VAULT_REGISTRY_CONTRACT_ID: CONTRACT,
      },
    }),
    { code: 1 },
  );
});
