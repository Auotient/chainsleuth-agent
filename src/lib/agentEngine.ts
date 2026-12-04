import type {
  AutonomousAlert,
  CandlePoint,
  GroundedClaim,
  InvestigationReport,
  MintSecurityFact,
  TargetPoolInfo,
} from '../types';

export function fmtUsd(n: number): string {
  if (!Number.isFinite(n)) return '$0';
  if (Math.abs(n) >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

/**
 * Pure, deterministic, zero-hallucination attribution engine.
 * Every single claim cites the exact CoinGecko / Solana RPC metric that produced it.
 */
export function synthesizeGroundedAttribution(
  pool: TargetPoolInfo,
  candles: CandlePoint[],
  mintFact: MintSecurityFact,
): {
  attributionLabel: InvestigationReport['attributionLabel'];
  confidencePct: number;
  executiveSummary: string;
  claims: GroundedClaim[];
} {
  const claims: GroundedClaim[] = [];
  const totalTxns = pool.buys24h + pool.sells24h;
  const buyPct = totalTxns > 0 ? Number(((pool.buys24h / totalTxns) * 100).toFixed(1)) : 50;
  const turnover = pool.reserveUsd > 0 ? Number((pool.volume24hUsd / pool.reserveUsd).toFixed(2)) : 0;

  // Analyze 72h OHLCV volume spike & range
  let volSpikeRatio = 1;
  let high72h = pool.priceUsd;
  let low72h = pool.priceUsd;
  if (candles.length >= 6) {
    high72h = Math.max(...candles.map((c) => c.high));
    low72h = Math.min(...candles.map((c) => c.low));
    const recent6 = candles.slice(-6).reduce((s, c) => s + c.volume, 0) / 6;
    const prior = candles.slice(0, -6);
    const priorAvg = prior.length > 0 ? prior.reduce((s, c) => s + c.volume, 0) / prior.length : recent6;
    volSpikeRatio = priorAvg > 0 ? Number((recent6 / priorAvg).toFixed(2)) : 1;
  }

  // Classify move attribution deterministically
  let attributionLabel: InvestigationReport['attributionLabel'] = 'RANGE_BOUND_CONSOLIDATION';
  if (pool.reserveUsd < 100_000 && Math.abs(pool.change24h) >= 20) {
    attributionLabel = 'THIN_LIQUIDITY_SPIKE';
  } else if (pool.change24h >= 12 && buyPct >= 54) {
    attributionLabel = volSpikeRatio >= 1.8 ? 'MOMENTUM_BREAKOUT' : 'ORGANIC_ACCUMULATION';
  } else if (pool.change24h <= -10 && buyPct <= 48) {
    attributionLabel = 'DISTRIBUTION_SELLOFF';
  } else if (Math.abs(pool.change24h) >= 8 && buyPct >= 52) {
    attributionLabel = 'ORGANIC_ACCUMULATION';
  }

  // Claim 1: Price driver & OHLCV structure
  const rangePct = low72h > 0 ? Number((((high72h - low72h) / low72h) * 100).toFixed(1)) : 0;
  claims.push({
    category: 'price-driver',
    severity: Math.abs(pool.change24h) >= 25 ? 'alert' : Math.abs(pool.change24h) >= 10 ? 'warn' : 'info',
    statement:
      candles.length >= 6
        ? `${pool.tokenSymbol} moved ${pool.change24h >= 0 ? '+' : ''}${pool.change24h.toFixed(1)}% (24h) and ${pool.change1h >= 0 ? '+' : ''}${pool.change1h.toFixed(1)}% (1h), spanning a ${rangePct}% 72h price range with recent 6h volume at ${volSpikeRatio}x baseline.`
        : `${pool.tokenSymbol} moved ${pool.change24h >= 0 ? '+' : ''}${pool.change24h.toFixed(1)}% over 24h (${pool.change1h >= 0 ? '+' : ''}${pool.change1h.toFixed(1)}% in 1h) on ${pool.dex}.`,
    citation: `CoinGecko /networks/solana/pools/${pool.poolAddress.slice(0, 8)}…/ohlcv/hour (${candles.length} candles)`,
  });

  // Claim 2: Order-flow attribution
  claims.push({
    category: 'order-flow',
    severity: buyPct > 72 || buyPct < 32 ? 'warn' : 'info',
    statement:
      buyPct >= 55
        ? `Buy-side order flow dominates (${buyPct}% buys across ${totalTxns.toLocaleString()} swaps), confirming demand-driven price pressure.`
        : buyPct <= 45
          ? `Sell-side flow dominates (${(100 - buyPct).toFixed(1)}% sells across ${totalTxns.toLocaleString()} swaps), pointing to active distribution.`
          : `Two-way order flow is balanced (${buyPct}% buys / ${(100 - buyPct).toFixed(1)}% sells across ${totalTxns.toLocaleString()} swaps).`,
    citation: `CoinGecko transactions.h24 (buys=${pool.buys24h}, sells=${pool.sells24h})`,
  });

  // Claim 3: Liquidity & Turnover check
  claims.push({
    category: 'liquidity',
    severity: pool.reserveUsd < 100_000 || turnover > 10 ? 'alert' : 'info',
    statement:
      pool.reserveUsd < 100_000
        ? `Thin pool liquidity (${fmtUsd(pool.reserveUsd)}) amplifies price swings; ${fmtUsd(pool.volume24hUsd)} 24h volume equals ${turnover}x reserve turnover.`
        : `Pool holds ${fmtUsd(pool.reserveUsd)} in reserves supporting ${fmtUsd(pool.volume24hUsd)} 24h volume (${turnover}x daily turnover).`,
    citation: `CoinGecko reserve_in_usd=${Math.round(pool.reserveUsd)}, volume_usd.h24=${Math.round(pool.volume24hUsd)}`,
  });

  // Claim 4: On-Chain Solana Mint Authority Audit
  if (mintFact.verified) {
    const freezeOn = Boolean(mintFact.freezeAuthority);
    const mintOn = Boolean(mintFact.mintAuthority);
    claims.push({
      category: 'onchain-security',
      severity: freezeOn ? 'alert' : mintOn ? 'warn' : 'info',
      statement: freezeOn
        ? `Solana Mainnet RPC confirms FREEZE AUTHORITY IS ACTIVE — issuer can freeze holder token accounts.`
        : mintOn
          ? `Freeze authority is disabled, but MINT AUTHORITY IS ACTIVE (supply can be expanded).`
          : `Solana Mainnet RPC verifies both Mint Authority and Freeze Authority are permanently revoked (supply ${mintFact.supplyFormatted || 'verified'}).`,
      citation: `Solana RPC getAccountInfo(${pool.tokenMint.slice(0, 8)}…)`,
    });
  } else {
    claims.push({
      category: 'onchain-security',
      severity: 'warn',
      statement: `Solana RPC mint authority read was unavailable during this run; verify mint ${pool.tokenMint.slice(0, 8)}… manually.`,
      citation: `Solana RPC fallback notice`,
    });
  }

  const confidencePct = Math.min(
    96,
    62 + (candles.length >= 24 ? 16 : 4) + (mintFact.verified ? 14 : 0) + (totalTxns >= 100 ? 4 : 0),
  );

  const labelReadable: Record<InvestigationReport['attributionLabel'], string> = {
    ORGANIC_ACCUMULATION: 'Organic Accumulation',
    MOMENTUM_BREAKOUT: 'High-Volume Momentum Breakout',
    DISTRIBUTION_SELLOFF: 'Distribution & Sell-Off Pressure',
    THIN_LIQUIDITY_SPIKE: 'Thin-Liquidity Volatility Spike',
    RANGE_BOUND_CONSOLIDATION: 'Range-Bound Two-Way Consolidation',
  };

  const executiveSummary = `Diagnosis: ${labelReadable[attributionLabel]} (${confidencePct}% data confidence). ${pool.pairName} (${pool.dex}) moved ${pool.change24h >= 0 ? '+' : ''}${pool.change24h.toFixed(1)}% in 24h on ${fmtUsd(pool.volume24hUsd)} volume (${buyPct}% buys) against ${fmtUsd(pool.reserveUsd)} reserves.`;

  return { attributionLabel, confidencePct, executiveSummary, claims };
}

/**
 * Autonomous anomaly scanner: detects unusual 1h/24h moves or Vol/TVL spikes across live Solana pools.
 */
export function scanAutonomousAlerts(pools: TargetPoolInfo[], nowIso: string): AutonomousAlert[] {
  const alerts: AutonomousAlert[] = [];
  for (const p of pools) {
    const turnover = p.reserveUsd > 0 ? p.volume24hUsd / p.reserveUsd : 0;
    if (Math.abs(p.change1h) >= 8) {
      alerts.push({
        id: `${p.poolAddress}-1h`,
        timeIso: nowIso,
        poolName: p.pairName,
        dex: p.dex,
        trigger: `Rapid 1h move (${p.change1h >= 0 ? '+' : ''}${p.change1h.toFixed(1)}%) on ${fmtUsd(p.volume24hUsd)} 24h vol`,
        severity: Math.abs(p.change1h) >= 15 ? 'alert' : 'warn',
        poolAddress: p.poolAddress,
      });
    } else if (turnover >= 12 && p.volume24hUsd >= 500_000) {
      alerts.push({
        id: `${p.poolAddress}-turn`,
        timeIso: nowIso,
        poolName: p.pairName,
        dex: p.dex,
        trigger: `Abnormal ${turnover.toFixed(1)}x Vol/TVL churn (${fmtUsd(p.volume24hUsd)} vol vs ${fmtUsd(p.reserveUsd)} TVL)`,
        severity: 'warn',
        poolAddress: p.poolAddress,
      });
    }
  }
  return alerts.slice(0, 6);
}
