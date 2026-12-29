import { createHash } from "node:crypto";

const BASE = process.env.BACKEND_URL ?? "http://localhost:3000";
const PUBLISHERS = [
  { address: process.env.PUBLISHER1_PUBLIC, key: process.env.PUBLISHER1_API_KEY },
  { address: process.env.PUBLISHER2_PUBLIC, key: process.env.PUBLISHER2_API_KEY },
];

const RESOURCES = [
  {
    publisherIdx: 0,
    title:        "Stellar Soroban Smart Contract Patterns (2025 Edition)",
    description:
      "A curated reference of production-tested Soroban contract patterns: " +
      "access control, upgradeable proxies, time-locks, circuit breakers, " +
      "and multi-sig. Includes annotated Rust source for each pattern.",
    price:        "0.50",
    externalUrl:  "https://developers.stellar.org/docs/build/smart-contracts/example-contracts",
  },
  {
    publisherIdx: 1,
    title:        "Stellar Network Analytics Dataset — Q1 2025",
    description:
      "Aggregated on-chain metrics for Stellar mainnet: daily active accounts, " +
      "payment volume by asset, DEX trade counts, and Soroban contract invocations. " +
      "CSV format, 90 days of data, updated weekly.",
    price:        "1.00",
    externalUrl:  "https://dashboard.stellar.org",
  },
  {
    publisherIdx: 0,
    title:        "x402 Payment Protocol — Integration Guide",
    description:
      "Step-by-step integration guide for the x402 HTTP payment protocol on Stellar. " +
      "Covers server middleware setup, client-side fetch wrapper, USDC settlement, " +
      "and receipt verification. Includes working Node.js + React examples.",
    price:        "0.25",
    externalUrl:  "https://github.com/x402-org/x402",
  },
];

async function request(path, { method = "GET", body, key, idempotencyKey } = {}) {
  const headers = { Accept: "application/json" };
  if (key) headers["x-api-key"] = key;
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(new URL(path, BASE), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(method + " " + path + " returned HTTP " + response.status);
  return response.json();
}

async function main() {
  if (PUBLISHERS.some(({ address, key }) => !address || !key)) {
    throw new Error("Set PUBLISHER1_PUBLIC, PUBLISHER2_PUBLIC, PUBLISHER1_API_KEY and PUBLISHER2_API_KEY for two existing Testnet publishers.");
  }

  const registry = await request("/registry/status");
  if (registry.network !== "testnet") throw new Error("Catalog seeding requires a Testnet backend.");

  const inventories = await Promise.all(PUBLISHERS.map(async ({ address, key }, index) => {
    const publisher = await request("/publishers/me", { key });
    if (publisher.walletAddress !== address) {
      throw new Error("API key does not match publisher " + (index + 1) + ".");
    }
    const existing = await request("/publishers/me/resources", { key });
    if (!Array.isArray(existing)) throw new Error("Could not read publisher " + (index + 1) + " resources.");
    return existing;
  }));

  for (const { publisherIdx, ...resource } of RESOURCES) {
    const existing = inventories[publisherIdx];
    const match = existing.find(({ title, externalUrl }) =>
      title === resource.title && externalUrl === resource.externalUrl);
    if (match) {
      console.log("Skipped " + resource.title + " (" + match.id + ")");
      continue;
    }

    const { key } = PUBLISHERS[publisherIdx];
    const idempotencyKey = createHash("sha256")
      .update(JSON.stringify([resource.title, resource.externalUrl]))
      .digest("hex");
    const created = await request("/resources", {
      method: "POST", body: resource, key, idempotencyKey,
    });
    existing.push({ ...resource, id: created.id });
    console.log("Created " + resource.title + " (" + created.id + ")");
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
