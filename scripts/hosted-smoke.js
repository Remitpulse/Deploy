/**
 * Read-only check of a hosted deployment. Needs no wallet, API key or
 * transaction.
 *
 * Usage:
 *   FRONTEND_URL=https://app BACKEND_URL=https://api \
 *   VAULT_REGISTRY_CONTRACT_ID=C... npm run smoke:hosted
 *
 * Add STELLAR_NETWORK=mainnet to check a mainnet deployment.
 */
import { pathToFileURL } from "node:url";

const DEFAULT_TIMEOUT_MS = 90_000; // a sleeping free-tier backend can be slow

async function request(url, { timeoutMs, readBody = true, ...init }) {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if (readBody) return { res, body: await res.text() };
    await res.body?.cancel();
    return { res };
  } catch (err) {
    if (err.name === "TimeoutError") {
      throw new Error(`no response from ${url} within ${timeoutMs} ms; check that the service is running`);
    }
    throw new Error(`could not reach ${url} (${err.cause?.code ?? err.message}); check the URL`);
  }
}

function parseInputs({ frontendUrl, backendUrl, contractId, network = "testnet" }) {
  if (network !== "testnet" && network !== "mainnet") {
    throw new Error("STELLAR_NETWORK must be testnet or mainnet");
  }
  if (!frontendUrl || !backendUrl || !contractId) {
    throw new Error("set FRONTEND_URL, BACKEND_URL and VAULT_REGISTRY_CONTRACT_ID");
  }
  if (!/^C[A-Z2-7]{55}$/.test(contractId)) {
    throw new Error("VAULT_REGISTRY_CONTRACT_ID is not a Stellar contract ID");
  }
  return { frontend: new URL(frontendUrl), backend: new URL(backendUrl), contractId, network };
}

export async function runHostedSmoke(inputs, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const { frontend, backend, contractId, network } = parseInputs(inputs);
  const origin = frontend.origin;
  const statusUrl = new URL("/registry/status", backend).href;
  const results = [];
  const check = async (name, fn) => {
    try {
      results.push({ name, ok: true, detail: await fn() });
    } catch (err) {
      results.push({ name, ok: false, detail: err.message });
    }
  };

  await check("Web app is reachable", async () => {
    const { res, body } = await request(frontend, { timeoutMs });
    if (!res.ok) throw new Error(`HTTP ${res.status}; check the Vercel deployment`);
    if (!/<title>[^<]*Remitpulse/i.test(body)) {
      throw new Error("the page title does not say Remitpulse; check which project serves this domain");
    }
    return `HTTP ${res.status}`;
  });

  let registry;
  let allowed;
  await check("Registry network and contract match", async () => {
    const { res, body } = await request(statusUrl, { timeoutMs, headers: { Origin: origin } });
    allowed = res.headers.get("access-control-allow-origin");
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${statusUrl}`);
    try {
      registry = JSON.parse(body);
    } catch {
      throw new Error(`${statusUrl} did not return JSON`);
    }
    if (registry.network !== network) {
      throw new Error(`network is "${registry.network}", expected "${network}"; check STELLAR_NETWORK`);
    }
    if (registry.contractId !== contractId) {
      throw new Error(`backend uses ${registry.contractId}, expected ${contractId}; update the backend settings`);
    }
    return `${network}, ${contractId}`;
  });

  await check("Backend allows the web app (CORS)", async () => {
    if (allowed === undefined) throw new Error("not checked because the backend did not respond");
    if (allowed !== origin) {
      throw new Error(`Access-Control-Allow-Origin is ${allowed ?? "missing"}, expected ${origin}; check ALLOWED_ORIGINS`);
    }
    return allowed;
  });

  await check("Database debug route is absent", async () => {
    const url = new URL("/debug/db", backend);
    const { res } = await request(url, { timeoutMs, readBody: false, redirect: "manual" });
    if (res.status !== 404) {
      throw new Error(`expected HTTP 404, received HTTP ${res.status}; deploy the hardened backend`);
    }
    return "HTTP 404";
  });

  return results;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const inCi = Boolean(process.env.GITHUB_ACTIONS);
  try {
    const results = await runHostedSmoke({
      frontendUrl: process.env.FRONTEND_URL,
      backendUrl: process.env.BACKEND_URL,
      contractId: process.env.VAULT_REGISTRY_CONTRACT_ID,
      network: process.env.STELLAR_NETWORK || undefined,
    });
    for (const r of results) {
      const line = `${r.name}: ${r.detail}`;
      console.log(inCi ? `::${r.ok ? "notice" : "error"}::${line}` : `${r.ok ? "PASS" : "FAIL"} ${line}`);
    }
    process.exitCode = results.every((r) => r.ok) ? 0 : 1;
  } catch (err) {
    console.error(`FAIL ${err.message}`);
    process.exitCode = 1;
  }
}
