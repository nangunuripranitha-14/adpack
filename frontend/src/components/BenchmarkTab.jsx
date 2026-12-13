import React, { useState } from 'react';

function RevenueComparisonChart({ rows }) {
  if (!rows.length) return null;
  const width = 620;
  const height = 240;
  const padLeft = 48;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(...rows.map((r) => Math.max(r.dpRevenue, r.greedyRevenue)), 1);
  const groupW = plotW / rows.length;
  const barW = Math.min(28, groupW * 0.32);

  return (
    <div className="chart-card">
      <h3>Greedy vs. DP Revenue (Dataset Scaling)</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Greedy vs DP Revenue Chart">
        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#d4d4d8" />

        {rows.map((row, i) => {
          const cx = padLeft + groupW * i + groupW / 2;
          const greedyH = (row.greedyRevenue / maxVal) * plotH;
          const dpH = (row.dpRevenue / maxVal) * plotH;
          const shortLabel =
            row.scenarioId === 'assignment-example-2'
              ? 'Ex. 2'
              : `n=${row.campaignCount}`;

          return (
            <g key={row.scenarioId}>
              <rect
                x={cx - barW - 2}
                y={padTop + plotH - greedyH}
                width={barW}
                height={greedyH}
                fill="#a1a1aa"
                rx="3"
              />
              <rect
                x={cx + 2}
                y={padTop + plotH - dpH}
                width={barW}
                height={dpH}
                fill="#18181b"
                rx="3"
              />
              <text
                x={cx}
                y={padTop + plotH + 16}
                textAnchor="middle"
                fontSize="11"
                fill="#71717a"
              >
                {shortLabel}
              </text>
              <text
                x={cx}
                y={padTop + plotH + 31}
                textAnchor="middle"
                fontSize="10"
                fill="#166534"
              >
                +{row.revenueGap}
              </text>
            </g>
          );
        })}

        <text x={padLeft - 6} y={padTop + 10} textAnchor="end" fontSize="10" fill="#71717a">
          {maxVal}
        </text>
        <text x={padLeft - 6} y={padTop + plotH} textAnchor="end" fontSize="10" fill="#71717a">
          0
        </text>
      </svg>
      <div className="chart-legend">
        <span><i className="dot greedy-dot" /> Greedy Revenue</span>
        <span><i className="dot dp-dot" /> 0/1 Knapsack DP Revenue</span>
        <span className="legend-gap">+N = Revenue Gap</span>
      </div>
    </div>
  );
}

function BudgetScalingChart({ rows }) {
  if (!rows.length) return null;
  const width = 620;
  const height = 240;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxTime = Math.max(...rows.map((r) => r.dpTimeMs), 0.01);

  const points = rows.map((row, i) => {
    const x =
      rows.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (rows.length - 1)) * plotW;
    const y = padTop + plotH - (row.dpTimeMs / maxTime) * plotH;
    return { x, y, row };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="chart-card">
      <h3>DP Runtime Scaling vs. Budget W — O(n·W)</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="DP Runtime vs Budget Chart">
        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#d4d4d8" />

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#18181b"
            strokeWidth="2.5"
            points={polylinePoints}
          />
        )}

        {points.map(({ x, y, row }) => (
          <g key={row.scenarioId}>
            <circle cx={x} cy={y} r="4.5" fill="#18181b" />
            <text
              x={x}
              y={y - 9}
              textAnchor="middle"
              fontSize="10"
              fill="#18181b"
            >
              {row.dpTimeMs} ms
            </text>
            <text
              x={x}
              y={padTop + plotH + 18}
              textAnchor="middle"
              fontSize="11"
              fill="#71717a"
            >
              W={row.budget}
            </text>
          </g>
        ))}

        <text x={padLeft - 6} y={padTop + 10} textAnchor="end" fontSize="10" fill="#71717a">
          {maxTime.toFixed(2)}ms
        </text>
        <text x={padLeft - 6} y={padTop + plotH} textAnchor="end" fontSize="10" fill="#71717a">
          0
        </text>
      </svg>
      <div className="chart-legend">
        <span>Demonstrates pseudo-polynomial O(n·W) runtime growth as integer budget W increases.</span>
      </div>
    </div>
  );
}

function CampaignRuntimeChart({ rows }) {
  if (!rows.length) return null;
  const width = 620;
  const height = 240;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxTime = Math.max(
    ...rows.map((r) => Math.max(r.greedyTimeMs, r.dpTimeMs, r.bruteForceSkipped ? 0 : r.bruteForceTimeMs || 0)),
    0.01
  );
  const groupW = plotW / rows.length;
  const barW = Math.min(20, groupW * 0.24);

  return (
    <div className="chart-card">
      <h3>Execution Time vs. Campaign Count (ms)</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Execution Time vs Campaign Count Chart">
        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#d4d4d8" />

        {rows.map((row, i) => {
          const cx = padLeft + groupW * i + groupW / 2;
          const greedyH = (row.greedyTimeMs / maxTime) * plotH;
          const dpH = (row.dpTimeMs / maxTime) * plotH;
          const bfH = !row.bruteForceSkipped && row.bruteForceTimeMs != null
            ? (row.bruteForceTimeMs / maxTime) * plotH
            : 0;

          return (
            <g key={row.scenarioId}>
              <rect
                x={cx - barW * 1.5 - 2}
                y={padTop + plotH - greedyH}
                width={barW}
                height={greedyH}
                fill="#a1a1aa"
                rx="3"
              />
              <rect
                x={cx - barW / 2}
                y={padTop + plotH - dpH}
                width={barW}
                height={dpH}
                fill="#18181b"
                rx="3"
              />
              {!row.bruteForceSkipped && (
                <rect
                  x={cx + barW / 2 + 2}
                  y={padTop + plotH - bfH}
                  width={barW}
                  height={bfH}
                  fill="#52525b"
                  rx="3"
                />
              )}
              <text
                x={cx}
                y={padTop + plotH + 18}
                textAnchor="middle"
                fontSize="11"
                fill="#71717a"
              >
                n={row.campaignCount}
              </text>
            </g>
          );
        })}

        <text x={padLeft - 6} y={padTop + 10} textAnchor="end" fontSize="10" fill="#71717a">
          {maxTime.toFixed(2)}ms
        </text>
        <text x={padLeft - 6} y={padTop + plotH} textAnchor="end" fontSize="10" fill="#71717a">
          0
        </text>
      </svg>
      <div className="chart-legend">
        <span><i className="dot greedy-dot" /> Greedy (ms)</span>
        <span><i className="dot dp-dot" /> 0/1 Knapsack DP (ms)</span>
        <span><i className="dot bf-dot" /> Brute Force (ms, when n &le; 15)</span>
      </div>
    </div>
  );
}

export default function BenchmarkTab({
  benchmarkData,
  loading,
  error,
  onRunBenchmark,
}) {
  const [campaignCountsText, setCampaignCountsText] = useState('10, 20, 30');
  const [scalingBudget, setScalingBudget] = useState('500');
  const [budgetsText, setBudgetsText] = useState('100, 500, 1000, 2500, 5000');

  const handleRun = (e) => {
    e.preventDefault();
    const campaignCounts = campaignCountsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    const budgetScalingBudgets = budgetsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);

    onRunBenchmark({
      campaignCounts: campaignCounts.length ? campaignCounts : undefined,
      scalingBudget: Number(scalingBudget) || undefined,
      budgetScalingBudgets: budgetScalingBudgets.length ? budgetScalingBudgets : undefined,
    });
  };

  const comparisons = benchmarkData?.comparisons || [];
  const datasetRows = comparisons.filter(
    (c) => c.category === 'campaign-count-scaling' || c.category === 'deterministic-counterexample'
  );
  const countScalingRows = comparisons.filter(
    (c) => c.category === 'campaign-count-scaling'
  );
  const budgetRows = comparisons.filter((c) => c.category === 'budget-scaling');

  const maxGapRow = comparisons.reduce(
    (best, cur) => (!best || cur.revenueGap > best.revenueGap ? cur : best),
    null
  );

  return (
    <div className="tab-content">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Live Benchmark &amp; Scaling Suite</h2>
            <p className="muted-text">
              Executes seeded, reproducible comparisons via <code>POST /api/benchmark</code> using high-resolution <code>process.hrtime.bigint()</code> algorithm-only timing.
            </p>
          </div>
        </div>

        <form onSubmit={handleRun} className="benchmark-form">
          <div className="form-field">
            <label htmlFor="counts-input">Campaign Counts (comma-separated)</label>
            <input
              id="counts-input"
              type="text"
              className="input-control"
              value={campaignCountsText}
              onChange={(e) => setCampaignCountsText(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="scaling-budget-input">Dataset Scaling Budget</label>
            <input
              id="scaling-budget-input"
              type="number"
              min="1"
              className="input-control"
              value={scalingBudget}
              onChange={(e) => setScalingBudget(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="budgets-input">Budget Scaling Values W</label>
            <input
              id="budgets-input"
              type="text"
              className="input-control"
              value={budgetsText}
              onChange={(e) => setBudgetsText(e.target.value)}
            />
          </div>
          <div className="form-field form-submit">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Running Benchmark...' : 'Run Benchmark Suite'}
            </button>
          </div>
        </form>

        {error && (
          <div className="error-banner" role="alert">
            <strong>Error:</strong> {error}
          </div>
        )}
      </section>

      {benchmarkData && (
        <>
          <section className="panel">
            <div className="comparison-banner">
              <div className="banner-stat">
                <span className="banner-label">Scenarios Tested</span>
                <span className="banner-value">{comparisons.length}</span>
              </div>
              <div className="banner-stat">
                <span className="banner-label">Largest Revenue Gap</span>
                <span className="banner-value">
                  {maxGapRow
                    ? `+${maxGapRow.revenueGap} (${maxGapRow.percentageImprovement}%)`
                    : '—'}
                </span>
              </div>
              <div className="banner-stat">
                <span className="banner-label">Seed / Repetitions</span>
                <span className="banner-value">
                  {benchmarkData.metadata.seed} / {benchmarkData.metadata.repetitions}x
                </span>
              </div>
              <div className="banner-stat">
                <span className="banner-label">Brute Force Cap</span>
                <span className="banner-value">
                  n &le; {benchmarkData.metadata.bruteForceBenchmarkCap}
                </span>
              </div>
            </div>

            <div className="charts-grid">
              <RevenueComparisonChart rows={datasetRows} />
              <BudgetScalingChart rows={budgetRows} />
              <CampaignRuntimeChart rows={countScalingRows} />
            </div>
          </section>

          <section className="panel">
            <h2>Scenario Results Table</h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th>n</th>
                    <th>Budget (W)</th>
                    <th>Greedy Rev</th>
                    <th>DP Rev</th>
                    <th>Revenue Gap</th>
                    <th>Greedy Time</th>
                    <th>DP Time</th>
                    <th>Brute Force Time</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.map((row) => (
                    <tr key={row.scenarioId}>
                      <td>{row.label}</td>
                      <td className="mono">{row.campaignCount}</td>
                      <td className="mono">{row.budget}</td>
                      <td className="mono">{row.greedyRevenue}</td>
                      <td className="mono strong">{row.dpRevenue}</td>
                      <td className="mono gap-cell">
                        +{row.revenueGap} ({row.percentageImprovement}%)
                      </td>
                      <td className="mono">{row.greedyTimeMs} ms</td>
                      <td className="mono">{row.dpTimeMs} ms</td>
                      <td className="mono">
                        {row.bruteForceSkipped ? 'Skipped (n > 15)' : `${row.bruteForceTimeMs} ms`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
