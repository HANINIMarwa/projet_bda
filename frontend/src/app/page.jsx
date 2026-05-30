"use client";
import { useState, useEffect, useCallback } from "react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from "recharts";

const API = "http://localhost:5000/api";

// ─── couleurs par ticker ───────────────────────────────────────────────────
const COLORS = ["#6366f1", "#14b8a6", "#f97316", "#e11d48", "#8b5cf6"];
const tickerColor = (t, i) => COLORS[i % COLORS.length];

// ─── composant : carte KPI ────────────────────────────────────────────────
function KpiCard({ label, value, sub, color = "#6366f1" }) {
  return (
    <div style={{
      background: "var(--card-bg)", border: "1px solid var(--border)",
      borderRadius: 12, padding: "16px 20px", minWidth: 140
    }}>
      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600, color }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

// ─── composant : badge conclusion ────────────────────────────────────────
function Badge({ ok, children }) {
  return (
    <span style={{
      display: "inline-block", padding: "4px 12px", borderRadius: 20,
      fontSize: 13, fontWeight: 500,
      background: ok ? "#dcfce7" : "#fee2e2",
      color: ok ? "#166534" : "#991b1b"
    }}>{children}</span>
  );
}

// ─── composant : tableau transactions ─────────────────────────────────────
function TransactionTable({ rows }) {
  if (!rows?.length) return <p style={{ color: "var(--muted)" }}>Aucune donnée.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border)" }}>
            {["Date", "Ouv.", "Haut", "Bas", "Clôt.", "Volume", "Rend.", "Dir."].map(h => (
              <th key={h} style={{ padding: "8px 10px", textAlign: "left", color: "var(--muted)", fontWeight: 500 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} style={{ borderBottom: "1px solid var(--border-light)", background: i % 2 ? "var(--row-alt)" : "transparent" }}>
              <td style={{ padding: "7px 10px", fontWeight: 500 }}>{r.Date}</td>
              <td style={{ padding: "7px 10px" }}>{Number(r.Open).toFixed(2)}</td>
              <td style={{ padding: "7px 10px", color: "#16a34a" }}>{Number(r.High).toFixed(2)}</td>
              <td style={{ padding: "7px 10px", color: "#dc2626" }}>{Number(r.Low).toFixed(2)}</td>
              <td style={{ padding: "7px 10px", fontWeight: 600 }}>{Number(r.Close).toFixed(2)}</td>
              <td style={{ padding: "7px 10px" }}>{Number(r.Volume).toLocaleString()}</td>
              <td style={{ padding: "7px 10px", color: r.Direction === "up" ? "#16a34a" : "#dc2626", fontWeight: 500 }}>
                {r.Direction === "up" ? "▲" : "▼"} {(Number(r.Daily_Return) * 100).toFixed(2)}%
              </td>
              <td style={{ padding: "7px 10px" }}>
                <span style={{
                  padding: "2px 8px", borderRadius: 10, fontSize: 11,
                  background: r.Direction === "up" ? "#dcfce7" : "#fee2e2",
                  color: r.Direction === "up" ? "#166534" : "#991b1b"
                }}>{r.Direction}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
//  COMPOSANT PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("prix");

  // ── état global ──────────────────────────────────────────────────────
  const [tickers, setTickers] = useState(["AAPL", "MSFT"]);
  const [tickerInput, setTickerInput] = useState("AAPL, MSFT");
  const [period, setPeriod] = useState("1y");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ── données ──────────────────────────────────────────────────────────
  const [priceData, setPriceData] = useState({});
  const [compareData, setCompareData] = useState(null);
  const [mwResult, setMwResult] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [txTicker, setTxTicker] = useState("AAPL");
  const [txPeriod, setTxPeriod] = useState("3mo");

  // ── chargement données prix ──────────────────────────────────────────
  const loadPrices = useCallback(async (tkrs, per) => {
    const results = {};
    for (const t of tkrs) {
      try {
        const res = await fetch(`${API}/historical?ticker=${t}&period=${per}`);
        const json = await res.json();
        if (json.data) results[t] = json.data;
      } catch {}
    }
    setPriceData(results);
  }, []);

  // ── chargement comparaison ───────────────────────────────────────────
  const loadCompare = useCallback(async (tkrs, per) => {
    try {
      const res = await fetch(`${API}/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tickers: tkrs, period: per })
      });
      const json = await res.json();
      setCompareData(json);
    } catch {}
  }, []);

  // ── chargement Mann-Whitney ──────────────────────────────────────────
  const loadMW = useCallback(async (tkrs, per) => {
    if (tkrs.length < 2) return;
    try {
      const res = await fetch(`${API}/mann-whitney`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker1: tkrs[0], ticker2: tkrs[1], period: per })
      });
      const json = await res.json();
      setMwResult(json);
    } catch {}
  }, []);

  // ── chargement transactions ──────────────────────────────────────────
  const loadTransactions = useCallback(async (t, p) => {
    try {
      const res = await fetch(`${API}/transactions?ticker=${t}&period=${p}&limit=60`);
      const json = await res.json();
      setTransactions(json.transactions || []);
    } catch {}
  }, []);

  // ── chargement global ────────────────────────────────────────────────
  const loadAll = useCallback(async () => {
    const tkrs = tickerInput.split(",").map(t => t.trim().toUpperCase()).filter(Boolean);
    setTickers(tkrs);
    setLoading(true);
    setError("");
    try {
      await Promise.all([
        loadPrices(tkrs, period),
        loadCompare(tkrs, period),
        loadMW(tkrs, period),
        loadTransactions(tkrs[0], txPeriod)
      ]);
    } catch (e) {
      setError("Erreur de connexion à l'API Flask. Vérifiez que le backend tourne sur le port 5000.");
    }
    setLoading(false);
  }, [tickerInput, period, txPeriod, loadPrices, loadCompare, loadMW, loadTransactions]);

  useEffect(() => { loadAll(); }, []);

  // ── données normalisées pour graphique comparatif ────────────────────
  const normalizedData = (() => {
    const allDates = Object.values(priceData).flatMap(d => d.map(r => r.Date));
    const uniqueDates = [...new Set(allDates)].sort();
    const bases = {};
    tickers.forEach(t => {
      if (priceData[t]?.[0]) bases[t] = priceData[t][0].Close;
    });
    return uniqueDates.map(date => {
      const row = { date };
      tickers.forEach(t => {
        const found = priceData[t]?.find(r => r.Date === date);
        if (found && bases[t]) row[t] = +((found.Close / bases[t] - 1) * 100).toFixed(2);
      });
      return row;
    }).filter(r => tickers.some(t => r[t] !== undefined));
  })();

  // ── distribution rendements pour histogramme ─────────────────────────
  const distributionData = (() => {
    if (!mwResult?.returns1) return [];
    const r1 = mwResult.returns1.map(v => v * 100);
    const r2 = mwResult.returns2.map(v => v * 100);
    const min = Math.min(...r1, ...r2);
    const max = Math.max(...r1, ...r2);
    const bins = 30;
    const step = (max - min) / bins;
    return Array.from({ length: bins }, (_, i) => {
      const lo = min + i * step, hi = lo + step;
      return {
        bin: lo.toFixed(1) + "%",
        [tickers[0]]: r1.filter(v => v >= lo && v < hi).length,
        [tickers[1]]: r2.filter(v => v >= lo && v < hi).length,
      };
    });
  })();

  const tabs = [
    { id: "prix", label: "📈 Prix" },
    { id: "comparaison", label: "⚖️ Comparaison" },
    { id: "test", label: "🧪 Mann-Whitney" },
    { id: "transactions", label: "📋 Transactions" },
  ];

  // ── styles ───────────────────────────────────────────────────────────
  const s = {
    page: { fontFamily: "system-ui, sans-serif", minHeight: "100vh", background: "var(--bg)", color: "var(--text)", padding: "0 0 40px" },
    header: { background: "linear-gradient(135deg,#4f46e5,#7c3aed)", color: "#fff", padding: "24px 32px 20px" },
    body: { maxWidth: 1200, margin: "0 auto", padding: "0 24px" },
    card: { background: "var(--card-bg)", border: "1px solid var(--border)", borderRadius: 16, padding: 24, marginBottom: 24 },
    tabRow: { display: "flex", gap: 4, borderBottom: "1px solid var(--border)", marginBottom: 28, marginTop: 24 },
    tab: (active) => ({
      padding: "10px 18px", borderRadius: "8px 8px 0 0", cursor: "pointer", fontSize: 14, fontWeight: 500,
      border: "none", background: active ? "var(--card-bg)" : "transparent",
      color: active ? "#6366f1" : "var(--muted)",
      borderBottom: active ? "2px solid #6366f1" : "2px solid transparent",
    }),
    input: { padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--card-bg)", color: "var(--text)", fontSize: 14 },
    btn: { padding: "9px 20px", borderRadius: 8, background: "#6366f1", color: "#fff", border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14 },
    row: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 24 },
    kpiRow: { display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 24 },
    sectionTitle: { fontSize: 18, fontWeight: 600, marginBottom: 16, marginTop: 0 },
  };

  return (
    <>
      <style>{`
        :root {
          --bg: #f8fafc; --card-bg: #fff; --text: #0f172a;
          --muted: #64748b; --border: #e2e8f0; --border-light: #f1f5f9; --row-alt: #f8fafc;
        }
        @media (prefers-color-scheme: dark) {
          :root {
            --bg: #0f172a; --card-bg: #1e293b; --text: #f1f5f9;
            --muted: #94a3b8; --border: #334155; --border-light: #1e293b; --row-alt: #1a2840;
          }
        }
        * { box-sizing: border-box; }
        body { margin: 0; }
      `}</style>

      <div style={s.page}>
        {/* ── header ── */}
        <div style={s.header}>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>
            📊 Dashboard Boursier — Test de Mann-Whitney U
          </h1>
          <p style={{ margin: "6px 0 0", opacity: 0.85, fontSize: 14 }}>
            BDA2 · Analyse et Extraction de Données · REDA & MARWA
          </p>
        </div>

        <div style={s.body}>
          {/* ── contrôles ── */}
          <div style={{ ...s.row, marginTop: 24 }}>
            <div>
              <label style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>Tickers (séparés par virgule)</label>
              <input style={{ ...s.input, width: 240 }} value={tickerInput}
                onChange={e => setTickerInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && loadAll()}
                placeholder="AAPL, MSFT, GOOGL" />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>Période</label>
              <select style={s.input} value={period} onChange={e => { setPeriod(e.target.value); }}>
                {["1mo","3mo","6mo","1y","2y","5y"].map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
            <button style={s.btn} onClick={loadAll} disabled={loading}>
              {loading ? "Chargement…" : "▶ Analyser"}
            </button>
            {error && <span style={{ color: "#dc2626", fontSize: 13 }}>{error}</span>}
          </div>

          {/* ── onglets ── */}
          <div style={s.tabRow}>
            {tabs.map(t => (
              <button key={t.id} style={s.tab(activeTab === t.id)} onClick={() => setActiveTab(t.id)}>{t.label}</button>
            ))}
          </div>

          {/* ══════════════════════════════════════════
              TAB 1 : PRIX
          ══════════════════════════════════════════ */}
          {activeTab === "prix" && (
            <>
              <div style={s.kpiRow}>
                {tickers.map((t, i) => {
                  const d = priceData[t];
                  if (!d?.length) return null;
                  const last = d[d.length - 1];
                  const first = d[0];
                  const change = ((last.Close - first.Close) / first.Close * 100).toFixed(2);
                  return (
                    <KpiCard key={t} label={t} value={`$${Number(last.Close).toFixed(2)}`}
                      sub={`${change > 0 ? "+" : ""}${change}% sur la période`}
                      color={tickerColor(t, i)} />
                  );
                })}
              </div>

              {tickers.map((t, i) => {
                const d = priceData[t];
                if (!d?.length) return null;
                const sample = d.filter((_, idx) => idx % Math.max(1, Math.floor(d.length / 120)) === 0);
                return (
                  <div key={t} style={s.card}>
                    <h3 style={{ ...s.sectionTitle, color: tickerColor(t, i) }}>{t} — Cours de clôture</h3>
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={sample}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="Date" tick={{ fontSize: 11 }} tickFormatter={v => v.slice(5)} interval={Math.floor(sample.length / 8)} />
                        <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
                        <Tooltip formatter={v => [`$${Number(v).toFixed(2)}`, "Clôture"]} labelFormatter={l => `Date : ${l}`} />
                        <Line type="monotone" dataKey="Close" stroke={tickerColor(t, i)} dot={false} strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                );
              })}
            </>
          )}

          {/* ══════════════════════════════════════════
              TAB 2 : COMPARAISON
          ══════════════════════════════════════════ */}
          {activeTab === "comparaison" && (
            <>
              {/* Performance relative normalisée */}
              <div style={s.card}>
                <h3 style={s.sectionTitle}>Performance relative (base 100)</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={normalizedData.filter((_, i) => i % Math.max(1, Math.floor(normalizedData.length / 120)) === 0)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={v => v.slice(5)} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${v > 0 ? "+" : ""}${v}%`} />
                    <Tooltip formatter={(v, name) => [`${v > 0 ? "+" : ""}${v}%`, name]} />
                    <Legend />
                    <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="4 4" />
                    {tickers.map((t, i) => (
                      <Line key={t} type="monotone" dataKey={t} stroke={tickerColor(t, i)} dot={false} strokeWidth={2} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* KPIs comparatifs */}
              {compareData?.stats && (
                <div style={s.card}>
                  <h3 style={s.sectionTitle}>Indicateurs clés</h3>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid var(--border)" }}>
                          <th style={{ padding: "10px 14px", textAlign: "left", color: "var(--muted)" }}>Indicateur</th>
                          {tickers.map((t, i) => (
                            <th key={t} style={{ padding: "10px 14px", color: tickerColor(t, i) }}>{t}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          ["Rendement annualisé", t => `${(compareData.stats[t]?.annualized_return * 100).toFixed(2)}%`],
                          ["Volatilité annualisée", t => `${(compareData.stats[t]?.annualized_volatility * 100).toFixed(2)}%`],
                          ["Ratio de Sharpe", t => compareData.stats[t]?.sharpe?.toFixed(3)],
                          ["Médiane journalière", t => `${(compareData.stats[t]?.median * 100).toFixed(4)}%`],
                          ["Asymétrie (skewness)", t => compareData.stats[t]?.skewness?.toFixed(3)],
                          ["Nb observations", t => compareData.stats[t]?.n],
                        ].map(([label, fn], ri) => (
                          <tr key={label} style={{ borderBottom: "1px solid var(--border-light)", background: ri % 2 ? "var(--row-alt)" : "transparent" }}>
                            <td style={{ padding: "9px 14px", fontWeight: 500 }}>{label}</td>
                            {tickers.map(t => (
                              <td key={t} style={{ padding: "9px 14px", textAlign: "center" }}>{compareData.stats[t] ? fn(t) : "—"}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* corrélations */}
                  {compareData.correlations && Object.keys(compareData.correlations).length > 0 && (
                    <div style={{ marginTop: 20 }}>
                      <h4 style={{ marginBottom: 10, fontWeight: 600 }}>Corrélations entre rendements</h4>
                      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                        {Object.entries(compareData.correlations).map(([pair, corr]) => (
                          <KpiCard key={pair} label={pair.replace("_vs_", " vs ")}
                            value={corr.toFixed(3)}
                            sub={Math.abs(corr) > 0.7 ? "corrélation forte" : Math.abs(corr) > 0.4 ? "corrélation modérée" : "corrélation faible"}
                            color={corr > 0.7 ? "#16a34a" : corr < 0.3 ? "#dc2626" : "#f59e0b"} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bar chart Sharpe */}
              {compareData?.stats && (
                <div style={s.card}>
                  <h3 style={s.sectionTitle}>Ratio de Sharpe comparatif</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={tickers.filter(t => compareData.stats[t]).map((t, i) => ({
                      ticker: t, sharpe: compareData.stats[t].sharpe, fill: tickerColor(t, i)
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="ticker" />
                      <YAxis />
                      <Tooltip formatter={v => [v.toFixed(3), "Sharpe"]} />
                      <Bar dataKey="sharpe" radius={[6, 6, 0, 0]}>
                        {tickers.map((t, i) => (
                          <rect key={t} fill={tickerColor(t, i)} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </>
          )}

          {/* ══════════════════════════════════════════
              TAB 3 : MANN-WHITNEY
          ══════════════════════════════════════════ */}
          {activeTab === "test" && (
            <>
              {mwResult && !mwResult.error ? (
                <>
                  {/* résultat principal */}
                  <div style={s.card}>
                    <h3 style={s.sectionTitle}>Résultat du Test de Mann-Whitney U</h3>
                    <div style={{ marginBottom: 16 }}>
                      <Badge ok={!mwResult.reject_h0}>{mwResult.conclusion}</Badge>
                    </div>
                    <div style={s.kpiRow}>
                      <KpiCard label="Statistique U" value={mwResult.u_statistic?.toFixed(0)} color="#6366f1" />
                      <KpiCard label="Score Z" value={mwResult.z_score?.toFixed(3)} color="#7c3aed" />
                      <KpiCard label="p-value" value={mwResult.p_value?.toFixed(5)}
                        sub={mwResult.reject_h0 ? `< α (${mwResult.alpha})` : `> α (${mwResult.alpha})`}
                        color={mwResult.reject_h0 ? "#dc2626" : "#16a34a"} />
                      <KpiCard label="Taille d'effet (r)" value={mwResult.effect_size_r?.toFixed(3)}
                        sub={mwResult.effect_label} color="#f59e0b" />
                    </div>

                    {/* interprétation */}
                    <div style={{ background: "var(--row-alt)", borderRadius: 10, padding: 16, fontSize: 14, lineHeight: 1.7 }}>
                      <strong>Hypothèses :</strong><br />
                      H₀ : Les distributions des rendements de <strong>{mwResult.label1}</strong> et <strong>{mwResult.label2}</strong> sont identiques.<br />
                      H₁ : Les distributions sont significativement différentes.<br /><br />
                      <strong>Interprétation :</strong>{" "}
                      {mwResult.reject_h0
                        ? `Avec p = ${mwResult.p_value?.toFixed(5)} < α = ${mwResult.alpha}, on rejette H₀. Il existe une différence statistiquement significative entre les rendements des deux actions. La taille d'effet est ${mwResult.effect_label} (r = ${mwResult.effect_size_r?.toFixed(3)}).`
                        : `Avec p = ${mwResult.p_value?.toFixed(5)} > α = ${mwResult.alpha}, on ne rejette pas H₀. Aucune différence statistiquement significative n'est détectée entre les deux distributions.`}
                    </div>
                  </div>

                  {/* stats des deux groupes */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
                    {[
                      [mwResult.label1, mwResult.group1_stats, mwResult.n1, 0],
                      [mwResult.label2, mwResult.group2_stats, mwResult.n2, 1],
                    ].map(([label, st, n, i]) => (
                      <div key={label} style={{ ...s.card, marginBottom: 0 }}>
                        <h4 style={{ color: tickerColor(label, i), marginTop: 0, marginBottom: 12 }}>{label}</h4>
                        <div style={{ fontSize: 13, lineHeight: 2 }}>
                          <div>📊 Médiane : <strong>{(st?.median * 100)?.toFixed(4)}%</strong></div>
                          <div>📈 Moyenne : <strong>{(st?.mean * 100)?.toFixed(4)}%</strong></div>
                          <div>📉 Écart-type : <strong>{(st?.std * 100)?.toFixed(4)}%</strong></div>
                          <div>🔢 Observations : <strong>{n}</strong></div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* histogramme distributions */}
                  <div style={s.card}>
                    <h3 style={s.sectionTitle}>Distribution des rendements journaliers</h3>
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={distributionData} barGap={0}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="bin" tick={{ fontSize: 10 }} interval={4} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <ReferenceLine x="0.0%" stroke="var(--muted)" strokeDasharray="4 4" />
                        {[mwResult.label1, mwResult.label2].map((t, i) => (
                          <Bar key={t} dataKey={t} fill={tickerColor(t, i)} opacity={0.75} />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </>
              ) : (
                <div style={s.card}>
                  <p style={{ color: "var(--muted)" }}>
                    {mwResult?.error || "Lancez une analyse avec au moins 2 tickers pour voir le test."}
                  </p>
                </div>
              )}
            </>
          )}

          {/* ══════════════════════════════════════════
              TAB 4 : TRANSACTIONS
          ══════════════════════════════════════════ */}
          {activeTab === "transactions" && (
            <>
              <div style={{ ...s.row, marginBottom: 20 }}>
                <div>
                  <label style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>Ticker</label>
                  <input style={s.input} value={txTicker} onChange={e => setTxTicker(e.target.value.toUpperCase())} placeholder="AAPL" />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>Période</label>
                  <select style={s.input} value={txPeriod} onChange={e => setTxPeriod(e.target.value)}>
                    {["1mo","3mo","6mo","1y"].map(p => <option key={p}>{p}</option>)}
                  </select>
                </div>
                <button style={s.btn} onClick={() => loadTransactions(txTicker, txPeriod)}>🔄 Charger</button>
              </div>

              {/* graphique volume */}
              {transactions.length > 0 && (
                <div style={s.card}>
                  <h3 style={s.sectionTitle}>Volume journalier — {txTicker}</h3>
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={transactions.filter((_, i) => i % Math.max(1, Math.floor(transactions.length / 60)) === 0)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="Date" tick={{ fontSize: 10 }} tickFormatter={v => v.slice(5)} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `${(v / 1e6).toFixed(0)}M`} />
                      <Tooltip formatter={v => [Number(v).toLocaleString(), "Volume"]} />
                      <Bar dataKey="Volume" fill="#6366f1" opacity={0.8} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div style={s.card}>
                <h3 style={s.sectionTitle}>Historique des transactions — {txTicker}</h3>
                <TransactionTable rows={transactions} />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
