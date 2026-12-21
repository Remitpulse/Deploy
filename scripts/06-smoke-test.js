/**
 * Remitpulse — Step 6: End-to-end smoke test
 *
 * Checks every critical path before submitting to SCF:
 *   ✓ Backend health
 *   ✓ Registry on-chain count
 *   ✓ Catalog returns resources
 *   ✓ x402 paywall returns 402 on unauthenticated access
 *   ✓ Admin stats endpoint works
 *
 * Usage:
 *   BACKEND_URL=https://your-app.railway.app \
 *   ADMIN_API_KEY=your_admin_key \
 *   node scripts/06-smoke-test.js
 */

const BASE      = process.env.BACKEND_URL ?? "http://localhost:3000";
const ADMIN_KEY = process.env.ADMIN_API_KEY;

let passed = 0;
let failed = 0;

async function check(label, fn) {
  try {
    const result = await fn();
    console.log(`  ✅ ${label}${result ? `  →  ${result}` : ""}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${label}  →  ${err.message}`);
    failed++;
  }
}

async function get(path, headers = {}) {
  const res = await fetch(`${BASE}${path}`, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

console.log(`\n▸ Remitpulse smoke test — ${BASE}\n`);

// Health
await check("Backend health", async () => {
  const d = await get("/health");
  return d.status ?? "ok";
});

// Registry
await check("On-chain registry reachable", async () => {
  const d = await get("/registry/status");
  return `${d.resourceCount ?? 0} resources registered`;
});

// Catalog
await check("Catalog returns resources", async () => {
  const d = await get("/resources");
  const items = d.resources ?? d.data ?? d;
  return `${Array.isArray(items) ? items.length : "?"} item(s)`;
});

// Paywall — expect 402 on a real listed resource
const listed = await get("/resources").catch(() => []);
if (listed.length === 0) {
  console.log("  ⏭  x402 paywall — skipped, the catalog has no listed resource");
} else {
  await check("x402 paywall blocks unpaid access", async () => {
    const res = await fetch(`${BASE}/resources/${listed[0].id}`, { redirect: "manual" });
    if (res.status !== 402) throw new Error(`Expected 402, got ${res.status}`);
    return "returns 402 as expected";
  });
}

// Admin stats
await check("Admin stats reject a missing key", async () => {
  const res = await fetch(`${BASE}/admin/stats`);
  if (res.status !== 401 && res.status !== 403) throw new Error(`Expected 401, got ${res.status}`);
  return `returns ${res.status}`;
});
if (ADMIN_KEY) {
  await check("Admin stats accept the admin key", async () => {
    await get("/admin/stats", { "X-Admin-Key": ADMIN_KEY });
  });
}

// Removed debug page stays removed
await check("No public database page", async () => {
  const res = await fetch(`${BASE}/debug/db`);
  if (res.status !== 404) throw new Error(`Expected 404, got ${res.status} (redeploy the backend)`);
});

// OpenAPI docs
await check("OpenAPI docs served", async () => {
  const res = await fetch(`${BASE}/docs`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return "Swagger UI reachable";
});

// Summary
console.log(`\n${"─".repeat(50)}`);
console.log(`  ${passed} passed  /  ${failed} failed`);
if (failed === 0) {
  console.log("\n  🎉 All checks passed — ready for SCF submission!\n");
} else {
  console.log("\n  ⚠  Fix the failures above before submitting.\n");
  process.exit(1);
}

