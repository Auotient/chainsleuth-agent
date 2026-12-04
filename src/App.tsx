import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  ExternalLink,
  Play,
  Radio,
  Search,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import type {
  AgentStepLog,
  AutonomousAlert,
  InvestigationReport,
  TargetPoolInfo,
} from './types';
import { fmtUsd, scanAutonomousAlerts } from './lib/agentEngine';
import {
  fetchWatchlistPools,
  runAutonomousInvestigation,
  searchPoolForAgent,
} from './lib/tools';

export default function App() {
  const [watchlist, setWatchlist] = useState<TargetPoolInfo[]>([]);
  const [alerts, setAlerts] = useState<AutonomousAlert[]>([]);
  const [autoMonitor, setAutoMonitor] = useState(true);
  const [lastScanIso, setLastScanIso] = useState<string>('');

  const [query, setQuery] = useState('');
  const [investigating, setInvestigating] = useState(false);
  const [liveSteps, setLiveSteps] = useState<AgentStepLog[]>([]);
  const [report, setReport] = useState<InvestigationReport | null>(null);
  const [expandedStep, setExpandedStep] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const investigatePool = async (pool: TargetPoolInfo) => {
    setInvestigating(true);
    setErrorMsg(null);
    setLiveSteps([]);
    try {
      const res = await runAutonomousInvestigation(pool, (s) => setLiveSteps(s));
      setReport(res);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Agent investigation failed');
    } finally {
      setInvestigating(false);
    }
  };

  const runMonitorSweep = async (autoRunFirst: boolean) => {
    try {
      const pools = await fetchWatchlistPools();
      const nowIso = new Date().toISOString();
      setWatchlist(pools);
      setLastScanIso(nowIso);
      const foundAlerts = scanAutonomousAlerts(pools, nowIso);
      setAlerts(foundAlerts);
      if (autoRunFirst && pools.length > 0) {
        // Prioritize first alerted pool if any, else top trending pool
        const target =
          (foundAlerts[0] && pools.find((p) => p.poolAddress === foundAlerts[0].poolAddress)) ||
          pools[0];
        await investigatePool(target);
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Watchlist sweep failed');
    }
  };

  useEffect(() => {
    void runMonitorSweep(true);
  }, []);

  useEffect(() => {
    if (!autoMonitor) return;
    const id = window.setInterval(() => {
      void runMonitorSweep(false);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoMonitor]);

  const handleQuerySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setInvestigating(true);
    setErrorMsg(null);
    try {
      const found = await searchPoolForAgent(q);
      if (!found) {
        setErrorMsg(`Agent could not locate a Solana DEX pool for "${q}".`);
        setInvestigating(false);
        return;
      }
      await investigatePool(found);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed');
      setInvestigating(false);
    }
  };

  const exportAuditJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chainsleuth-${report.pool.tokenSymbol.toLowerCase()}-${report.runId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stepsToRender = investigating ? liveSteps : report?.steps || liveSteps;

  return (
    <div className="agent-shell">
      {/* Header */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Bot size={19} />
          </div>
          <div>
            <h1>ChainSleuth Agent</h1>
            <p className="sub">Autonomous Solana &ldquo;Why Did It Move?&rdquo; &amp; Due-Diligence Agent</p>
          </div>
        </div>

        <form className="cmd-form" onSubmit={handleQuerySubmit}>
          <Search size={15} className="muted-ic" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask agent to investigate any Solana token or mint (e.g. BONK, SOL)…"
          />
          <button type="submit" className="btn-run" disabled={investigating}>
            <Play size={13} /> {investigating ? 'Running…' : 'Investigate'}
          </button>
        </form>

        <div className="status-group">
          <button
            type="button"
            className={`monitor-pill ${autoMonitor ? 'on' : ''}`}
            onClick={() => setAutoMonitor((v) => !v)}
          >
            <Radio size={13} />
            <span>{autoMonitor ? 'Auto-Monitor ON (30s)' : 'Auto-Monitor Paused'}</span>
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="err-strip">
          <AlertTriangle size={14} /> {errorMsg}
        </div>
      )}

      {/* Split Agent Workspace */}
      <div className="workspace">
        {/* Left Rail: Autonomous Alerts + Watchlist */}
        <aside className="rail">
          <div className="rail-section">
            <div className="rail-head">
              <span>AUTONOMOUS ANOMALY ALERTS</span>
              <span className="badge-cnt">{alerts.length}</span>
            </div>
            {alerts.length === 0 ? (
              <p className="empty-sm">Monitoring live Solana pools for rapid 1h moves or Vol/TVL spikes…</p>
            ) : (
              <div className="alert-list">
                {alerts.map((al) => (
                  <button
                    key={al.id}
                    className={`alert-card ${al.severity}`}
                    onClick={() => {
                      const found = watchlist.find((p) => p.poolAddress === al.poolAddress);
                      if (found) void investigatePool(found);
                    }}
                  >
                    <div className="al-top">
                      <strong>{al.poolName}</strong>
                      <span className="dex">{al.dex}</span>
                    </div>
                    <p>{al.trigger}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rail-section grow">
            <div className="rail-head">
              <span>LIVE SOLANA WATCHLIST</span>
              <span className="muted-xs">{lastScanIso ? lastScanIso.slice(11, 19) + ' UTC' : ''}</span>
            </div>
            <div className="watch-list">
              {watchlist.map((p) => {
                const active = report?.pool.poolAddress === p.poolAddress;
                return (
                  <button
                    key={p.poolAddress}
                    className={`watch-item ${active ? 'active' : ''}`}
                    onClick={() => void investigatePool(p)}
                  >
                    <div className="wi-top">
                      <strong>{p.pairName}</strong>
                      <span className={p.change24h >= 0 ? 'pos' : 'neg'}>
                        {p.change24h >= 0 ? '+' : ''}
                        {p.change24h.toFixed(1)}%
                      </span>
                    </div>
                    <div className="wi-meta">
                      <span>{p.dex}</span>
                      <span>Vol {fmtUsd(p.volume24hUsd)}</span>
                      <span>TVL {fmtUsd(p.reserveUsd)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Panel: Live Tool Trace + Grounded Attribution */}
        <main className="main">
          {report ? (
            <>
              {/* Executive Diagnosis Banner */}
              <section className="diag-card">
                <div className="diag-top">
                  <div>
                    <div className="diag-kicker">
                      <Cpu size={13} /> AUTONOMOUS ATTRIBUTION · RUN {report.runId.toUpperCase()}
                    </div>
                    <h2>
                      {report.pool.pairName}{' '}
                      <span className="tag-diag">{report.attributionLabel.replace(/_/g, ' ')}</span>
                    </h2>
                    <p className="exec-text">{report.executiveSummary}</p>
                  </div>
                  <div className="conf-box">
                    <div className="conf-num">{report.confidencePct}%</div>
                    <div className="conf-lbl">DATA CONFIDENCE</div>
                  </div>
                </div>

                <div className="diag-foot">
                  <div className="links">
                    <a
                      href={`https://solscan.io/token/${report.pool.tokenMint}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Solscan Mint <ExternalLink size={12} />
                    </a>
                    <a
                      href={`https://www.geckoterminal.com/solana/pools/${report.pool.poolAddress}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      CoinGecko Pool <ExternalLink size={12} />
                    </a>
                  </div>
                  <button className="btn-export" onClick={exportAuditJson}>
                    <Download size={13} /> Export JSON Evidence Receipt
                  </button>
                </div>
              </section>

              {/* Two-Column Core: Grounded Claims + Live 4-Step Tool Trace */}
              <section className="two-col">
                {/* Grounded Claims with Citations */}
                <div className="panel-card">
                  <div className="panel-head">
                    <h3>Data-Grounded Findings (Zero Hallucination)</h3>
                    <span className="muted-xs">Every claim cites live API / RPC output</span>
                  </div>
                  <div className="claims-list">
                    {report.claims.map((c, idx) => (
                      <div key={idx} className={`claim-card ${c.severity}`}>
                        <div className="claim-ic">
                          {c.severity === 'alert' ? (
                            <ShieldAlert size={17} />
                          ) : c.severity === 'warn' ? (
                            <AlertTriangle size={17} />
                          ) : (
                            <CheckCircle2 size={17} />
                          )}
                        </div>
                        <div className="claim-body">
                          <div className="claim-cat">{c.category.toUpperCase()}</div>
                          <p>{c.statement}</p>
                          <div className="citation">Source: {c.citation}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live 4-Step Agent Tool Execution Trace */}
                <div className="panel-card">
                  <div className="panel-head">
                    <h3>
                      <Terminal size={15} /> Autonomous Tool Execution Trace
                    </h3>
                    <span className="muted-xs">{stepsToRender.length} verified tool calls</span>
                  </div>

                  <div className="trace-list">
                    {stepsToRender.map((s) => {
                      const open = expandedStep === s.id;
                      return (
                        <div key={s.id} className="trace-item">
                          <button
                            type="button"
                            className="trace-btn"
                            onClick={() => setExpandedStep(open ? null : s.id)}
                          >
                            <div className="trace-left">
                              <span className="step-num">#{s.step}</span>
                              <div>
                                <div className="tool-name">{s.tool}</div>
                                <div className="tool-ep">{s.endpoint}</div>
                              </div>
                            </div>
                            <div className="trace-right">
                              <span className={`st-pill ${s.status}`}>{s.durationMs}ms</span>
                              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </div>
                          </button>
                          <p className="trace-sum">{s.summary}</p>
                          {open && (
                            <pre className="json-box">{JSON.stringify(s.evidence, null, 2)}</pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </>
          ) : (
            <div className="loading-box">
              Running initial autonomous Solana investigation via CoinGecko API &amp; Solana RPC…
            </div>
          )}
        </main>
      </div>

      <footer className="footer">
        <span>
          Autonomous market telemetry &amp; OHLCV candles <strong>Powered by CoinGecko API</strong> (
          <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">
            coingecko.com
          </a>
          ) · On-chain mint security via Solana Mainnet RPC.
        </span>
        <span className="muted-xs">ChainSleuth Agent · Open-Source Autonomous Research Tool</span>
      </footer>
    </div>
  );
}
