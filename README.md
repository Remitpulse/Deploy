# Remitpulse Deploy

<p align="center">
  <a href="https://github.com/Remitpulse/Deploy/actions/workflows/ci.yml"><img src="https://github.com/Remitpulse/Deploy/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Node.js-20-6da13f" alt="Node.js 20">
  <img src="https://img.shields.io/badge/Stellar-x402-7D00FF" alt="Stellar x402">
  <img src="https://img.shields.io/badge/network-Testnet-blue" alt="Testnet">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT"></a>
</p>

Deployment runbook and scripts for the Remitpulse platform, a marketplace for digital resources paid for with USDC on Stellar over HTTP 402 (x402).

## Repositories

| Repo | What it is | Deployed to |
|---|---|---|
| [contracts](https://github.com/Remitpulse/contracts) | Soroban smart contracts | Stellar testnet |
| [backend](https://github.com/Remitpulse/backend) | Express API, Postgres and file storage | Render |
| [frontend](https://github.com/Remitpulse/frontend) | React web app | Vercel |

Current testnet: [web app](https://remitpulse-testnet.vercel.app) · [API health](https://remitpulse-testnet-api.onrender.com/health)

The [verified Testnet flow](https://github.com/Remitpulse/frontend#verified-testnet-flow) shows Freighter registration and a purchase of a file for 0.05 Testnet USDC. The [confirmed purchase receipt](https://remitpulse-testnet-api.onrender.com/payments/tolisqayg7utqjylkpviyh3g/receipt) and [Stellar settlement](https://stellar.expert/explorer/testnet/tx/b58ddd10729457ec80ec1571c77e01fa84a208392c9ae4ddedfabca57acbec4f) verify the payment. The download preserved `stellar-fee-reference.txt` after [backend PR #99](https://github.com/Remitpulse/backend/pull/99).

Deploy in this order: contracts, database, backend, frontend. You need Node.js 20 or later.

## 1. Contracts

Add the `DEPLOYER_SECRET` and `BACKEND_SECRET` Actions secrets in `Remitpulse/contracts`, then run the [Testnet Deploy workflow](https://github.com/Remitpulse/contracts/actions/workflows/testnet-deploy.yml). Admins are set at deployment. Copy the new IDs into `deployed/contract-ids.env` there and into the backend settings.

| Contract | Current testnet ID |
|---|---|
| vault-registry | `CCWGENZYX6JDEUJJX4VBQCLLC2BRJO4MNXDQ7H6VNONCKHSUVP3R2PMV` |
| access-lease | `CBJLTC6CO67ONAREIC7L7NRUEG4FFJ5X7F6JP226X2FFDEZDC6VFRXU4` |
| subscription | `CCQXGNXDECJJ7PRLNFAAFDXBBWKMGN6C35W2WI7UZW4UZXH7FL2KT7RV` |

To create and fund testnet wallets:

```bash
npm install
npm run keys
npm run fund -- G... G...
```

Keep secret keys in a password manager. Never commit them.

## 2. Database and storage

Create a Supabase project and a storage bucket named `resources`. Note the Postgres connection string, project URL and service role key. From a checkout of the backend, with `DATABASE_URL` set, run `npm run db:migrate`.

## 3. Backend (Render)

Create a web service from `Remitpulse/backend` using its `Dockerfile`, with these environment variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `BASE_URL` | the service's public URL |
| `ALLOWED_ORIGINS` | the web app's URL |
| `STELLAR_NETWORK` | `testnet` |
| `NETWORK` | `stellar:testnet` |
| `VAULT_REGISTRY_CONTRACT_ID`, `REGISTRY_CONTRACT_ID` | vault-registry ID |
| `PAY_TO` | platform wallet public key |
| `AGENT_SECRET_KEY`, `REGISTRY_SECRET_KEY` | secret keys |
| `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | from step 2 |
| `OPENROUTER_API_KEY` | for AI verification |
| `ADMIN_API_KEY` | a long random string |

See the backend's `.env.example` and `src/config.ts` for optional settings.

## 4. Frontend (Vercel)

Import `Remitpulse/frontend` and set `VITE_API_URL` to the backend URL and `VITE_STELLAR_NETWORK` to `testnet`. Do not add any API key: creators enter their own in the app.

## 5. Seed and check

```bash
BACKEND_URL=https://your-api \
PUBLISHER1_PUBLIC=G... PUBLISHER2_PUBLIC=G... \
npm run seed

BACKEND_URL=https://your-api ADMIN_API_KEY=... npm run smoke
```

Seeded resources stay hidden until verified from **My Vault** in the web app.

## Check a hosted deployment

A read-only check that the web app loads, the backend reports the expected Testnet contract, CORS allows the app, and the old database debug URL returns HTTP 404. No wallet, key or transaction is needed.

```bash
FRONTEND_URL=https://remitpulse-testnet.vercel.app \
BACKEND_URL=https://remitpulse-testnet-api.onrender.com \
VAULT_REGISTRY_CONTRACT_ID=CCWGENZYX6JDEUJJX4VBQCLLC2BRJO4MNXDQ7H6VNONCKHSUVP3R2PMV \
npm run smoke:hosted
```

It exits nonzero on a failure or timeout. You can also run the **Hosted smoke test** workflow from the Actions tab. `npm test` runs the pass and fail cases against a local fixture.

## Attribution

This runbook and its deployment scripts build on [AtriumMind’s deployment repository](https://github.com/AtriumMind/AtriumMind-deploy). The [Remitpulse rename commit](https://github.com/Remitpulse/Deploy/commit/0798118) preserves that history. Later Remitpulse work includes the Render and Vercel runbook, updated seed and smoke test scripts, and script CI.

This repository is distributed under the [MIT License](./LICENSE).
