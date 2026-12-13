import React from 'react';
import { PRESETS, generateRandomPack } from '../presets';

function ChannelEfficiencyChart({ campaigns, result }) {
  const width = 560;
  const height = 195;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const dpIds = new Set(result?.dp?.selectedCampaignIds || []);
  const greedyIds = new Set(result?.greedy?.selectedCampaignIds || []);

  const parsed = campaigns.map((c) => {
    const cost = Math.max(0, Number(c.cost) || 0);
    const revenue = Math.max(0, Number(c.revenue) || 0);
    const ratio = cost > 0 ? revenue / cost : 0;
    const inDp = dpIds.has(c.id);
    const inGreedy = greedyIds.has(c.id);
    return { ...c, cost, revenue, ratio, inDp, inGreedy };
  });

  const maxCost = Math.max(...parsed.map((c) => c.cost), 10);
  const maxRev = Math.max(...parsed.map((c) => c.revenue), 10);
  const maxRatio = Math.max(...parsed.map((c) => c.ratio), 1);

  // Group identical (cost, revenue) points so overlapping bubbles like B(5,6) and C(5,6) separate cleanly
  const coordCounts = new Map();
  parsed.forEach((c) => {
    const key = `${c.cost}:${c.revenue}`;
    coordCounts.set(key, (coordCounts.get(key) || 0) + 1);
  });
  const coordSeen = new Map();

  return (
    <div className="bento-card">
      <div className="bento-card-head">
        <div>
          <h3>Channel Efficiency</h3>
          <span className="card-sub">Cost vs. Expected Revenue (Bubble Size = Ratio)</span>
        </div>
        <div className="legend-inline">
          <span><i className="dot dp-dot" /> DP Selected</span>
          <span><i className="dot greedy-dot" /> Greedy Only</span>
          <span><i className="dot muted-dot" /> Unselected</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Channel Efficiency Scatter Plot">
        {[0.25, 0.5, 0.75, 1].map((t) => {
          const gy = padTop + plotH * (1 - t);
          return (
            <line
              key={t}
              x1={padLeft}
              y1={gy}
              x2={width - padRight}
              y2={gy}
              stroke="#e4e4e7"
              strokeDasharray="3 3"
            />
          );
        })}

        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#d4d4d8" />

        {/* Efficiency trend reference line */}
        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={width - padRight}
          y2={padTop + 14}
          stroke="#a1a1aa"
          strokeOpacity="0.6"
          strokeWidth="1.5"
        />

        {parsed.map((c, i) => {
          const key = `${c.cost}:${c.revenue}`;
          const totalAtCoord = coordCounts.get(key) || 1;
          const idxAtCoord = coordSeen.get(key) || 0;
          coordSeen.set(key, idxAtCoord + 1);

          const offsetX = totalAtCoord > 1 ? (idxAtCoord - (totalAtCoord - 1) / 2) * 26 : 0;
          const x = padLeft + (c.cost / maxCost) * (plotW - 24) + 12 + offsetX;
          const y = padTop + plotH - (c.revenue / maxRev) * (plotH - 14) - 4;
          const r = 6 + (c.ratio / maxRatio) * 9;

          let fill = '#d4d4d8';
          let stroke = '#a1a1aa';
          if (c.inDp) {
            fill = '#18181b';
            stroke = '#18181b';
          } else if (c.inGreedy) {
            fill = '#a1a1aa';
            stroke = '#52525b';
          }

          return (
            <g key={`${c.id}-${i}`}>
              <circle
                cx={x}
                cy={y}
                r={r}
                fill={fill}
                fillOpacity="0.9"
                stroke={stroke}
                strokeWidth="1.5"
              />
              {parsed.length <= 14 && (
                <text
                  x={x}
                  y={y - r - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#18181b"
                >
                  {c.id}
                </text>
              )}
            </g>
          );
        })}

        <text x={padLeft - 6} y={padTop + 10} textAnchor="end" fontSize="10" fill="#71717a">
          {maxRev}
        </text>
        <text x={padLeft - 6} y={padTop + plotH} textAnchor="end" fontSize="10" fill="#71717a">
          0
        </text>
        <text x={width / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="#71717a">
          Campaign Cost (Max: {maxCost})
        </text>
      </svg>
    </div>
  );
}

function GrowthModelingChart({ result }) {
  if (!result) {
    return (
      <div className="bento-card">
        <h3>Growth Modeling</h3>
        <p className="muted-text">Run optimization to compare algorithm revenues.</p>
      </div>
    );
  }

  const entries = [
    { key: 'greedy', label: 'Greedy', rev: result.greedy.totalRevenue, color: '#a1a1aa' },
    { key: 'dp', label: '0/1 DP', rev: result.dp.totalRevenue, color: '#18181b' },
  ];
  if (result.bruteForceAvailable && result.bruteForce) {
    entries.push({
      key: 'bf',
      label: 'Brute Force',
      rev: result.bruteForce.totalRevenue,
      color: '#52525b',
    });
  }

  const width = 270;
  const height = 138;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxRev = Math.max(...entries.map((e) => e.rev), 1);
  const colW = plotW / entries.length;
  const barW = Math.min(34, colW * 0.5);

  const linePts = entries
    .map((e, i) => {
      const cx = padLeft + colW * i + colW / 2;
      const y = padTop + plotH - (e.rev / maxRev) * plotH;
      return `${cx},${y}`;
    })
    .join(' ');

  return (
    <div className="bento-card">
      <div className="bento-card-head">
        <div>
          <h3>Growth Modeling</h3>
          <span className="card-sub">Revenue by Algorithm</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Growth Modeling Chart">
        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#d4d4d8" />

        {entries.map((e, i) => {
          const cx = padLeft + colW * i + colW / 2;
          const barH = (e.rev / maxRev) * plotH;
          return (
            <g key={e.key}>
              <rect
                x={cx - barW / 2}
                y={padTop + plotH - barH}
                width={barW}
                height={barH}
                fill={e.color}
                rx="4"
              />
              <text
                x={cx}
                y={padTop + plotH - barH - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#18181b"
              >
                {e.rev}
              </text>
              <text
                x={cx}
                y={padTop + plotH + 16}
                textAnchor="middle"
                fontSize="10"
                fill="#71717a"
              >
                {e.label}
              </text>
            </g>
          );
        })}

        <polyline fill="none" stroke="#18181b" strokeWidth="1.5" strokeOpacity="0.35" points={linePts} />
        <text x={padLeft - 5} y={padTop + 8} textAnchor="end" fontSize="9" fill="#71717a">
          {maxRev}
        </text>
        <text x={padLeft - 5} y={padTop + plotH} textAnchor="end" fontSize="9" fill="#71717a">
          0
        </text>
      </svg>
    </div>
  );
}

function SpendOptimizationChart({ result }) {
  if (!result) {
    return (
      <div className="bento-card">
        <h3>Spend Optimization</h3>
        <p className="muted-text">Budget utilization curve appears after optimization.</p>
      </div>
    );
  }

  const width = 270;
  const height = 138;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const dpPct = result.dp.budgetUtilization;
  const greedyPct = result.greedy.budgetUtilization;

  const dpY = padTop + plotH - (dpPct / 100) * plotH;
  const greedyY = padTop + plotH - (greedyPct / 100) * plotH;
  const baseY = padTop + plotH;

  return (
    <div className="bento-card">
      <div className="bento-card-head">
        <div>
          <h3>Spend Optimization</h3>
          <span className="card-sub">Budget Utilization (%)</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Spend Optimization Chart">
        <defs>
          <linearGradient id="dpAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#18181b" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#18181b" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="greedyAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a1a1aa" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#a1a1aa" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <line x1={padLeft} y1={baseY} x2={width - padRight} y2={baseY} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={baseY} stroke="#d4d4d8" />

        {/* DP Smooth Area */}
        <path
          d={`M ${padLeft} ${baseY} C ${padLeft + plotW * 0.3} ${dpY}, ${padLeft + plotW * 0.6} ${dpY}, ${width - padRight} ${dpY} L ${width - padRight} ${baseY} Z`}
          fill="url(#dpAreaGrad)"
        />
        <path
          d={`M ${padLeft} ${baseY} C ${padLeft + plotW * 0.3} ${dpY}, ${padLeft + plotW * 0.6} ${dpY}, ${width - padRight} ${dpY}`}
          fill="none"
          stroke="#18181b"
          strokeWidth="2.2"
        />

        {/* Greedy Smooth Area */}
        <path
          d={`M ${padLeft} ${baseY} C ${padLeft + plotW * 0.35} ${greedyY + 8}, ${padLeft + plotW * 0.65} ${greedyY}, ${width - padRight} ${greedyY} L ${width - padRight} ${baseY} Z`}
          fill="url(#greedyAreaGrad)"
        />
        <path
          d={`M ${padLeft} ${baseY} C ${padLeft + plotW * 0.35} ${greedyY + 8}, ${padLeft + plotW * 0.65} ${greedyY}, ${width - padRight} ${greedyY}`}
          fill="none"
          stroke="#71717a"
          strokeWidth="2"
          strokeDasharray="4 3"
        />

        <circle cx={width - padRight - 2} cy={dpY} r="4" fill="#18181b" />
        <text x={width - padRight - 6} y={dpY - 7} textAnchor="end" fontSize="10" fontWeight="700" fill="#18181b">
          DP {dpPct}%
        </text>

        <circle cx={width - padRight - 2} cy={greedyY} r="4" fill="#71717a" />
        <text x={width - padRight - 6} y={Math.min(baseY - 6, greedyY + 14)} textAnchor="end" fontSize="10" fontWeight="700" fill="#71717a">
          Greedy {greedyPct}%
        </text>

        <text x={padLeft - 5} y={padTop + 8} textAnchor="end" fontSize="9" fill="#71717a">
          100%
        </text>
        <text x={padLeft - 5} y={baseY} textAnchor="end" fontSize="9" fill="#71717a">
          0%
        </text>
        <text x={width / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="#71717a">
          Budget W = {result.budget}
        </text>
      </svg>
    </div>
  );
}

export default function OptimizerTab({
  budget,
  setBudget,
  campaigns,
  setCampaigns,
  result,
  loading,
  error,
  onOptimize,
}) {
  const applyPreset = (preset) => {
    setBudget(String(preset.budget));
    setCampaigns(preset.campaigns.map((c) => ({ ...c })));
  };

  const applyRandom = (count) => {
    const pack = generateRandomPack(count);
    setBudget(String(pack.budget));
    setCampaigns(pack.campaigns);
  };

  const addCampaign = () => {
    const nextNum = campaigns.length + 1;
    setCampaigns([
      ...campaigns,
      {
        id: `C${nextNum}`,
        name: `Campaign ${nextNum}`,
        cost: 5,
        revenue: 8,
      },
    ]);
  };

  const updateCampaign = (index, field, value) => {
    const next = campaigns.map((c, idx) => {
      if (idx !== index) return c;
      if (field === 'cost' || field === 'revenue') {
        return { ...c, [field]: value === '' ? '' : Number(value) };
      }
      return { ...c, [field]: value };
    });
    setCampaigns(next);
  };

  const removeCampaign = (index) => {
    setCampaigns(campaigns.filter((_, idx) => idx !== index));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onOptimize();
  };

  return (
    <div className="bento-grid">
      {/* LEFT COLUMN: Resource Efficiency & Inputs */}
      <section className="bento-col-left bento-card">
        <div className="bento-card-head">
          <div>
            <h3>Resource Efficiency</h3>
            <span className="card-sub">Configure Budget &amp; Campaigns</span>
          </div>
        </div>

        <div className="hero-metric-box">
          <div className="hero-number">
            {result ? result.dp.totalRevenue : budget || 0}
            <span className="hero-unit">{result ? 'Optimal Rev' : 'Budget W'}</span>
          </div>
          <div className="hero-subrow">
            <span className="accent-cyan">
              Budget: {result ? `${result.dp.totalCost}/${result.budget}` : budget || 0}
            </span>
            <span className="accent-green">
              {result ? `+${result.comparison.percentageImprovement}% vs Greedy` : `${campaigns.length} slots`}
            </span>
          </div>
        </div>

        <div className="preset-grid">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className="btn btn-secondary btn-sm"
              title={preset.description}
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyRandom(10)}>
            Random 10
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyRandom(20)}>
            Random 20
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyRandom(30)}>
            Random 30
          </button>
        </div>

        <form onSubmit={handleSubmit} className="left-form">
          <div className="budget-inline">
            <label className="field-label" htmlFor="budget-input">
              Total Budget (W)
            </label>
            <input
              id="budget-input"
              type="number"
              min="0"
              step="1"
              className="input-control budget-input"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>

          <div className="campaign-list-header">
            <span>Campaigns ({campaigns.length})</span>
            <div className="mini-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={addCampaign}>
                + Add
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCampaigns([])}>
                Clear
              </button>
            </div>
          </div>

          <div className="campaign-scroll">
            {campaigns.length === 0 ? (
              <p className="muted-text empty-pad">
                No campaigns. Add one or pick a preset above.
              </p>
            ) : (
              campaigns.map((c, index) => (
                <div key={`${index}-${c.id}`} className="campaign-row-card">
                  <div className="row-top">
                    <input
                      type="text"
                      className="input-control id-input"
                      value={c.id}
                      onChange={(e) => updateCampaign(index, 'id', e.target.value)}
                      placeholder="ID"
                      aria-label={`Campaign ${index + 1} ID`}
                    />
                    <input
                      type="text"
                      className="input-control"
                      value={c.name ?? ''}
                      onChange={(e) => updateCampaign(index, 'name', e.target.value)}
                      placeholder="Name"
                      aria-label={`Campaign ${index + 1} Name`}
                    />
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={() => removeCampaign(index)}
                      title="Delete campaign"
                    >
                      &times;
                    </button>
                  </div>
                  <div className="row-bottom">
                    <label>
                      Cost
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="input-control"
                        value={c.cost}
                        onChange={(e) => updateCampaign(index, 'cost', e.target.value)}
                      />
                    </label>
                    <label>
                      Revenue
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="input-control"
                        value={c.revenue}
                        onChange={(e) => updateCampaign(index, 'revenue', e.target.value)}
                      />
                    </label>
                    <div className="ratio-chip">
                      <span>Ratio</span>
                      <strong>
                        {Number(c.cost) > 0 ? (Number(c.revenue) / Number(c.cost)).toFixed(2) : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {error && (
            <div className="error-banner" role="alert">
              <strong>Validation / API Error:</strong> {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Optimizing...' : 'Run Optimization'}
          </button>
        </form>
      </section>

      {/* CENTER COLUMN: Scatter Plot + Bottom 2 Charts */}
      <section className="bento-col-center">
        <ChannelEfficiencyChart campaigns={campaigns} result={result} />

        <div className="center-bottom-grid">
          <GrowthModelingChart result={result} />
          <SpendOptimizationChart result={result} />
        </div>
      </section>

      {/* RIGHT COLUMN: Executive Summary */}
      <aside className="bento-col-right">
        <div className="bento-card">
          <div className="bento-card-head">
            <div>
              <h3>Executive Summary</h3>
              <span className="card-sub">DP Optimal vs. Greedy Baseline</span>
            </div>
            {result && <span className="optimal-pill">Optimal</span>}
          </div>

          {!result ? (
            <p className="muted-text">Click Run Optimization to view executive metrics.</p>
          ) : (
            <>
              <div className="exec-kpi-pair">
                <div className="exec-kpi dp">
                  <span className="kpi-label">0/1 Knapsack DP</span>
                  <span className="kpi-val">{result.dp.totalRevenue}</span>
                  <span className="kpi-sub accent-cyan">
                    {result.dp.budgetUtilization}% used &bull; {result.dp.executionTimeMs} ms
                  </span>
                </div>
                <div className="exec-kpi greedy">
                  <span className="kpi-label">Greedy Baseline</span>
                  <span className="kpi-val">{result.greedy.totalRevenue}</span>
                  <span className="kpi-sub accent-orange">
                    {result.greedy.budgetUtilization}% used &bull; {result.greedy.executionTimeMs} ms
                  </span>
                </div>
              </div>

              <div className="exec-callout">
                <div className="callout-title">
                  Revenue Gap: +{result.comparison.revenueDifference} ({result.comparison.percentageImprovement}%)
                </div>
                <p>
                  DP used <strong>{result.dp.totalCost}/{result.budget}</strong> (unused:{' '}
                  <strong>{result.dp.unusedBudget}</strong>). Greedy used{' '}
                  <strong>{result.greedy.totalCost}/{result.budget}</strong> (unused:{' '}
                  <strong>{result.greedy.unusedBudget}</strong>).
                </p>
              </div>
            </>
          )}
        </div>

        {result && (
          <>
            <div className="bento-card card-optimal">
              <div className="bento-card-head">
                <h3>DP Selected ({result.dp.selectedCampaigns.length})</h3>
                <span className="timing-pill">{result.dp.executionTimeMs} ms</span>
              </div>
              {result.dp.selectedCampaigns.length === 0 ? (
                <p className="muted-text">None selected.</p>
              ) : (
                <ul className="selected-list compact">
                  {result.dp.selectedCampaigns.map((c) => (
                    <li key={c.id} className="selected-item">
                      <span><strong>{c.id}</strong> {c.name !== c.id ? `(${c.name})` : ''}</span>
                      <span className="mono">C:{c.cost} R:{c.revenue}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bento-card">
              <div className="bento-card-head">
                <h3>Greedy Selected ({result.greedy.selectedCampaigns.length})</h3>
                <span className="timing-pill">{result.greedy.executionTimeMs} ms</span>
              </div>
              {result.greedy.selectedCampaigns.length === 0 ? (
                <p className="muted-text">None selected.</p>
              ) : (
                <ul className="selected-list compact">
                  {result.greedy.selectedCampaigns.map((c) => (
                    <li key={c.id} className="selected-item">
                      <span><strong>{c.id}</strong> {c.name !== c.id ? `(${c.name})` : ''}</span>
                      <span className="mono">C:{c.cost} R:{c.revenue}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bento-card">
              <div className="bento-card-head">
                <h3>Brute Force Check</h3>
                {result.bruteForceAvailable && result.bruteForce ? (
                  <span className="timing-pill">{result.bruteForce.executionTimeMs} ms</span>
                ) : null}
              </div>
              {result.bruteForceAvailable && result.bruteForce ? (
                <p className="muted-text">
                  Verified optimal revenue <strong>{result.bruteForce.totalRevenue}</strong> (diff:{' '}
                  {result.comparison.bruteForceRevenueDifference}).
                </p>
              ) : (
                <div className="notice-box">{result.bruteForceMessage}</div>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
