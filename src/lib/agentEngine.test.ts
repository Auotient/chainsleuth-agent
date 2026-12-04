import { describe, expect, it } from 'vitest';
import { scanAutonomousAlerts, synthesizeGroundedAttribution } from './agentEngine';
import type { CandlePoint, MintSecurityFact, TargetPoolInfo } from '../types';

describe('ChainSleuth grounded attribution engine', () => {
  it('diagnoses high-volume breakout with exact citations and high confidence', () => {
    const pool: TargetPoolInfo = {
      poolAddress: 'PoolBreakout111',
      pairName: 'SOL / USDC',
      dex: 'orca',
      tokenSymbol: 'SOL',
      tokenMint: 'So11111111111111111111111111111111111111112',
      priceUsd: 80,
      change1h: 4.5,
      change24h: 18.2,
      reserveUsd: 20_000_000,
      volume24hUsd: 95_000_000,
      buys24h: 15_000,
      sells24h: 10_000,
      poolCreatedAt: '2024-01-01T00:00:00Z',
    };
    const candles: CandlePoint[] = Array.from({ length: 30 }, (_, i) => ({
      ts: 1700000000 + i * 3600,
      open: 70,
      high: 82,
      low: 68,
      close: i < 24 ? 71 : 80,
      volume: i < 24 ? 100_000 : 350_000,
    }));
    const mint: MintSecurityFact = {
      verified: true,
      mintAuthority: null,
      freezeAuthority: null,
      supplyFormatted: '580M',
      isToken2022: false,
    };

    const res = synthesizeGroundedAttribution(pool, candles, mint);
    expect(res.attributionLabel).toBe('MOMENTUM_BREAKOUT');
    expect(res.confidencePct).toBeGreaterThanOrEqual(90);
    expect(res.claims.length).toBe(4);
    expect(res.claims.every((c) => c.citation.length > 10)).toBe(true);
  });

  it('flags thin liquidity spikes and generates autonomous anomaly alerts', () => {
    const thinPool: TargetPoolInfo = {
      poolAddress: 'PoolThin999',
      pairName: 'MEME / SOL',
      dex: 'pumpswap',
      tokenSymbol: 'MEME',
      tokenMint: 'ThinMint11111111111111111111111111111111111',
      priceUsd: 0.01,
      change1h: 22.5,
      change24h: 85.0,
      reserveUsd: 40_000,
      volume24hUsd: 900_000,
      buys24h: 500,
      sells24h: 200,
      poolCreatedAt: null,
    };
    const res = synthesizeGroundedAttribution(thinPool, [], {
      verified: true,
      mintAuthority: null,
      freezeAuthority: 'BadActor111',
      supplyFormatted: '1B',
      isToken2022: false,
    });
    expect(res.attributionLabel).toBe('THIN_LIQUIDITY_SPIKE');
    expect(res.claims.some((c) => c.category === 'onchain-security' && c.severity === 'alert')).toBe(true);

    const alerts = scanAutonomousAlerts([thinPool], '2026-12-03T12:00:00Z');
    expect(alerts.length).toBe(1);
    expect(alerts[0].severity).toBe('alert');
  });
});
