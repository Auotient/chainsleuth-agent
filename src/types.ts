export interface AgentStepLog {
  id: string;
  step: number;
  tool: string;
  endpoint: string;
  status: 'running' | 'done' | 'warn';
  durationMs: number;
  summary: string;
  evidence: Record<string, unknown>;
}

export interface GroundedClaim {
  category: 'price-driver' | 'order-flow' | 'liquidity' | 'onchain-security' | 'verdict';
  severity: 'info' | 'warn' | 'alert';
  statement: string;
  citation: string;
}

export interface TargetPoolInfo {
  poolAddress: string;
  pairName: string;
  dex: string;
  tokenSymbol: string;
  tokenMint: string;
  priceUsd: number;
  change1h: number;
  change24h: number;
  reserveUsd: number;
  volume24hUsd: number;
  buys24h: number;
  sells24h: number;
  poolCreatedAt: string | null;
}

export interface CandlePoint {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MintSecurityFact {
  verified: boolean;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supplyFormatted: string | null;
  isToken2022: boolean;
}

export interface InvestigationReport {
  runId: string;
  timestampIso: string;
  pool: TargetPoolInfo;
  candles: CandlePoint[];
  mintFact: MintSecurityFact;
  steps: AgentStepLog[];
  claims: GroundedClaim[];
  attributionLabel:
    | 'ORGANIC_ACCUMULATION'
    | 'MOMENTUM_BREAKOUT'
    | 'DISTRIBUTION_SELLOFF'
    | 'THIN_LIQUIDITY_SPIKE'
    | 'RANGE_BOUND_CONSOLIDATION';
  confidencePct: number;
  executiveSummary: string;
}

export interface AutonomousAlert {
  id: string;
  timeIso: string;
  poolName: string;
  dex: string;
  trigger: string;
  severity: 'warn' | 'alert';
  poolAddress: string;
}
