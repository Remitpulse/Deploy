# Remitpulse — Deployment Runbook

Complete step-by-step guide to go from zero to a live testnet deployment
ready for SCF Build Award submission.

Current testnet: [web app](https://remitpulse-testnet.vercel.app) · [API](https://remitpulse-testnet-api.onrender.com/health) (hosted on Render; the Railway steps below are an alternative).

**Total time: ~3 hours** (mostly waiting for builds/deploys)

---

## Overview

```
Step 1  Generate keypairs          (5 min)
Step 2  Fund testnet accounts      (5 min)
Step 3  Build + deploy contracts   (20 min — mostly build time)
Step 4  Initialise contracts       (5 min)
Step 5  Deploy backend to Railway  (20 min)
Step 6  Run migrations             (5 min)
Step 7  Deploy frontend to Vercel  (10 min — already linked to GitHub)
Step 8  Seed the catalog           (10 min)
Step 9  Smoke test                 (5 min)
Step 10 Record demo video          (30 min)
```

---

## Prerequisites

Install these before starting:

```bash
# Rust + wasm target
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source ~/.cargo/env
rustup target add wasm32v1-none

# Soroban CLI
cargo install --locked stellar-cli
stellar --version

# Node.js 20+ (for scripts)
node --version   # should print v20.x.x

# Railway CLI (optional — can use dashboard instead)
npm install -g @railway/cli
```

---

## Steps

### Step 1 — Generate keypairs

```bash
cd Remitpulse-contracts   # or the deploy folder
node scripts/01-generate-keypairs.js
```

Copy all 5 keypairs into a password manager **right now**.

### Step 2 — Fund testnet accounts

```bash
node scripts/02-fund-accounts.js \
  G[DEPLOYER]  G[BACKEND]  G[PUBLISHER1]  G[PUBLISHER2]  G[BUYER1]
```

Verify at: https://stellar.expert/explorer/testnet/account/G[DEPLOYER]

### Step 3–4 — Deploy contracts

Use the **Testnet Deploy** workflow in [Remitpulse/contracts](https://github.com/Remitpulse/contracts/actions/workflows/testnet-deploy.yml). Admins are set at deployment, so no separate init step is needed.

| Contract | Current Testnet ID |
|---|---|
| vault-registry | `CCWGENZYX6JDEUJJX4VBQCLLC2BRJO4MNXDQ7H6VNONCKHSUVP3R2PMV` |
| access-lease | `CBJLTC6CO67ONAREIC7L7NRUEG4FFJ5X7F6JP226X2FFDEZDC6VFRXU4` |
| subscription | `CCQXGNXDECJJ7PRLNFAAFDXBBWKMGN6C35W2WI7UZW4UZXH7FL2KT7RV` |

---

### Step 5 — Deploy backend to Railway

Follow: [docs/railway-deploy.md](./docs/railway-deploy.md)

Key env vars to set in Railway:
```
DATABASE_URL         = your Supabase connection string
VAULT_REGISTRY_CONTRACT_ID  = from contract-ids.env
REGISTRY_CONTRACT_ID            = from contract-ids.env
AGENT_SECRET_KEY     = your BACKEND secret key
ADMIN_API_KEY        = openssl rand -hex 32
```

### Step 6 — Run migrations

In Railway shell:
```bash
npm run db:migrate
```

### Step 7 — Frontend already on Vercel

Your frontend is already connected to GitHub. Just update the env vars:
```
VITE_API_URL = https://[your-railway-app].up.railway.app
```
Then trigger a redeploy in Vercel.

### Step 8 — Seed the catalog

```bash
BACKEND_URL=https://[your-railway-app].up.railway.app \
node scripts/05-seed-catalog.js
```

Set `PUBLISHER1_PUBLIC` and `PUBLISHER2_PUBLIC` first. This publishes 3 resources; each stays hidden until verified from **My Vault** in the web app.

### Step 9 — Smoke test

```bash
BACKEND_URL=https://[your-railway-app].up.railway.app \
ADMIN_API_KEY=[your_admin_key] \
node scripts/06-smoke-test.js
```

All checks should pass. Fix any failures before submitting.

### Step 10 — Record demo video

SCF requires a 3–5 minute demo video. Record:
1. Show the live URL (https://remitpulse-testnet.vercel.app)
2. Connect Freighter wallet
3. Browse the catalog — show 3 real resources
4. Click "Buy" on one resource — approve the USDC payment
5. Show the content delivered
6. Open Stellar Expert — show the contract interactions on-chain
7. Show admin panel (`/admin/stats`) — proves backend is live
8. Show GitHub repos — all 3, with recent commits and green CI

Upload to YouTube (unlisted) and paste the URL in the SCF submission form.

---

## After deployment — update the SCF submission

In `docs/SCF-submission.md`, replace these placeholders:
- `C[CONTRACT_ID]` with your actual contract IDs from `contract-ids.env`
- `https://remitpulse-backend.up.railway.app` with your actual Railway URL
- `https://remitpulse.vercel.app` with your actual Vercel URL
- Add the demo video URL in Section 12

Then submit the interest form at: https://communityfund.stellar.org/awards

---

## Troubleshooting

See [docs/contract-deploy-guide.md](./docs/contract-deploy-guide.md) for contract issues.
See [docs/railway-deploy.md](./docs/railway-deploy.md) for backend issues.

For SCF questions: Stellar Dev Discord → #scf-general

---

## Repo siblings

| Repo | Description |
|---|---|
| [Remitpulse-frontend](https://github.com/Remitpulse/frontend) | React UI |
| [Remitpulse-backend](https://github.com/Remitpulse/backend) | Express API |
| [Remitpulse-contracts](https://github.com/Remitpulse/contracts) | Soroban contracts |
