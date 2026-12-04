# ChainSleuth Agent — Autonomous Solana "Why Did It Move?" & Due-Diligence Agent

> **Track:** AI Agents — *Long Tail: a CoinGecko API Hackathon on Solana*
> **Core Question:** *Does it act reliably on its own, and are its answers grounded in data?*

**ChainSleuth Agent** is an autonomous, zero-hallucination Solana investigation agent. It continuously monitors live Solana DEX pools for anomalous 1-hour price moves or Vol/TVL spikes, automatically runs a **4-step tool execution pipeline** across **CoinGecko's Solana On-Chain API** and **Solana Mainnet RPC**, and emits a **cited attribution report** where every single claim links to an expandable JSON evidence receipt.

![ChainSleuth Agent Console](docs/screenshots/01-chainsleuth-live.png)

---

## Key Capabilities

- **Autonomous 30-Second Anomaly Monitor**: Polls live Solana pools on a background schedule and flags rapid 1h swings (`>=8%`) or abnormal Vol/TVL churn (`>=12x`), allowing instant one-click deep investigation.
- **4-Step Transparent Tool Trace (`src/lib/tools.ts`)**:
  1. `coingecko.pool_snapshot` — locks live pool reserves, 24h volume, and 1h/24h price change.
  2. `coingecko.ohlcv_hourly` — pulls 72 hourly OHLCV candles to measure volume surge ratio & 72h range.
  3. `solana_rpc.getAccountInfo` — queries Solana Mainnet RPC (`jsonParsed`) to inspect live SPL `mintAuthority`, `freezeAuthority`, and total supply.
  4. `chainsleuth.attribute_move` — deterministically classifies the move (`MOMENTUM_BREAKOUT`, `ORGANIC_ACCUMULATION`, `DISTRIBUTION_SELLOFF`, `THIN_LIQUIDITY_SPIKE`, or `RANGE_BOUND_CONSOLIDATION`) with a data-confidence score (`0–96%`).
- **Zero-Hallucination Evidence Receipts**: Every claim cites its exact CoinGecko or Solana RPC source, and every tool call expands to reveal its raw JSON payload + one-click **Export JSON Evidence Receipt**.

![ChainSleuth Grounded Findings](docs/screenshots/02-chainsleuth-trace.png)

---

## How CoinGecko API is used

CoinGecko's Solana On-Chain API powers autonomous discovery, search, and multi-timeframe attribution in [`src/lib/tools.ts`](src/lib/tools.ts):

1. `GET /networks/solana/trending_pools?page=1` — feeds the 30-second autonomous anomaly scanner.
2. `GET /search/pools?query={q}&network=solana&page=1` — resolves arbitrary user token/mint investigation prompts.
3. `GET /networks/solana/pools/{address}/ohlcv/hour?aggregate=1&limit=72` — computes 6h-vs-baseline volume surge ratios and 72h price range bounds.
4. Supports CoinGecko **Pro / Analyst API** (`VITE_COINGECKO_API_KEY` + `VITE_COINGECKO_API_TIER=pro`), **Demo API**, and zero-config public fallback.

*Market & Solana DEX data **Powered by CoinGecko API** ([coingecko.com](https://www.coingecko.com/)).*

---

## How Solana is used

1. **Live Solana Mainnet RPC Security Verification**: Executes JSON-RPC `getAccountInfo` (`jsonParsed`) across CORS-friendly Solana Mainnet endpoints (`solana-rpc.publicnode.com`, `solana.drpc.org`, `api.mainnet-beta.solana.com`) to verify live SPL `mintAuthority`, `freezeAuthority`, supply, and Token-2022 program ownership.
2. **Direct Solana Explorer Grounding**: Every attribution report links directly to the live token mint on **Solscan** and the live Solana pool on **CoinGecko**.

---

## Local Setup & Running

```bash
git clone https://github.com/Auotient/chainsleuth-agent.git
cd chainsleuth-agent
cp .env.example .env
npm install
npm test
npm run dev
```
