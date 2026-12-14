import React, { useState } from 'react';
import { formatCurrencyINR, formatImprovementPercent } from '../formatters';
import { BENCHMARK_LIMITS, validateBenchmarkForm } from '../validation';

function CapacityComparisonChart({ rows }) {
  if (!rows.length) return null;
  const width = 620;
  const height = 240;
  const padLeft = 48;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(...rows.map((r) => Math.max(r.dpCapacity, r.greedyCapacity)), 1);
  const groupW = plotW / rows.length;
  const barW = Math.min(28, groupW * 0.32);

  return (
    <div className="chart-card">
      <h3>Greedy vs. DP Capacity (Dataset Scaling)</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Greedy vs DP Capacity Chart">
        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#d4d4d8" />

        {rows.map((row, i) => {
          const cx = padLeft + groupW * i + groupW / 2;
          const greedyH = (row.greedyCapacity / maxVal) * plotH;
          const dpH = (row.dpCapacity / maxVal) * plotH;
          const shortLabel =
            row.scenarioId === 'cloudwise-example'
              ? 'EC2 Ex.'
              : `n=${row.resourceCount}`;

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
                +{row.capacityGap} CU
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
        <span><i className="dot greedy-dot" /> Greedy Capacity (CU)</span>
        <span><i className="dot dp-dot" /> 0/1 Knapsack DP Capacity (CU)</span>
        <span className="legend-gap">+N CU = Capacity Gap</span>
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
      <h3>DP Runtime Scaling vs. Budget B — O(n·B)</h3>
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
              fontSize="10"
              fill="#71717a"
            >
              {formatCurrencyINR(row.budget)}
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
        <span>Demonstrates pseudo-polynomial O(n·B) runtime growth as integer INR budget B increases.</span>
      </div>
    </div>
  );
}

function ResourceRuntimeChart({ rows }) {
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
      <h3>Execution Time vs. Resource Count (ms)</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Execution Time vs Resource Count Chart">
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
                n={row.resourceCount}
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
  const [resourceCountsText, setResourceCountsText] = useState('10, 20, 30');
  const [scalingBudget, setScalingBudget] = useState('5000');
  const [budgetsText, setBudgetsText] = useState('2500, 5000, 10000, 20000, 30000');
  const [localError, setLocalError] = useState('');

  const handleRun = (e) => {
    e.preventDefault();
    setLocalError('');

    const validation = validateBenchmarkForm({
      resourceCountsText,
      scalingBudget,
      budgetsText,
    });
    if (!validation.ok) {
      setLocalError(validation.error);
      return;
    }

    onRunBenchmark(validation.config);
  };

  const displayError = localError || error;

  const comparisons = benchmarkData?.comparisons || [];
  const datasetRows = comparisons.filter(
    (c) => c.category === 'resource-count-scaling' || c.category === 'deterministic-counterexample'
  );
  const countScalingRows = comparisons.filter(
    (c) => c.category === 'resource-count-scaling'
  );
  const budgetRows = comparisons.filter((c) => c.category === 'budget-scaling');

  const maxGapRow = comparisons.reduce(
    (best, cur) => (!best || cur.capacityGap > best.capacityGap ? cur : best),
    null
  );

  return (
    <div className="tab-content">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Live Benchmark &amp; Scaling Suite</h2>
            <p className="muted-text">
              Executes seeded, reproducible comparisons on illustrative INR cloud resource datasets via <code>POST /api/benchmark</code> using median <code>process.hrtime.bigint()</code> algorithm-only timings.
            </p>
          </div>
        </div>

        <form onSubmit={handleRun} noValidate className="benchmark-form">
          <div className="form-field">
            <label htmlFor="counts-input">Resource Counts (1–100, comma-separated)</label>
            <input
              id="counts-input"
              type="text"
              className="input-control"
              value={resourceCountsText}
              disabled={loading}
              onChange={(e) => {
                setLocalError('');
                setResourceCountsText(e.target.value);
              }}
            />
          </div>
          <div className="form-field">
            <label htmlFor="scaling-budget-input">Dataset Scaling Budget (₹1–₹50,000)</label>
            <input
              id="scaling-budget-input"
              type="number"
              min="1"
              max={BENCHMARK_LIMITS.maxBudget}
              step="1"
              className="input-control"
              value={scalingBudget}
              disabled={loading}
              onChange={(e) => {
                setLocalError('');
                setScalingBudget(e.target.value);
              }}
            />
          </div>
          <div className="form-field">
            <label htmlFor="budgets-input">Budget Scaling Values B (₹1–₹50,000)</label>
            <input
              id="budgets-input"
              type="text"
              className="input-control"
              value={budgetsText}
              disabled={loading}
              onChange={(e) => {
                setLocalError('');
                setBudgetsText(e.target.value);
              }}
            />
          </div>
          <div className="form-field form-submit">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Running Benchmark...' : 'Run Benchmark Suite'}
            </button>
          </div>
        </form>

        <div className="benchmark-methodology">
          <strong>What this benchmark measures:</strong> Identical seeded datasets (<code>mulberry32</code>, default seed <code>20261211</code>) run <strong>5 warm-ups</strong> (excluded) plus <strong>15 repetitions</strong> per scenario using <code>process.hrtime.bigint()</code> around algorithm execution only, reporting median runtime in milliseconds. Brute Force runs only when <code>n &le; 15</code>.
        </div>

        {loading && (
          <div className="loading-row benchmark-loading">
            <progress aria-label="Running benchmark suite" />
            <span className="muted-text">
              Executing seeded resource-count scaling, budget scaling, and EC2 counterexample scenarios...
            </span>
          </div>
        )}

        {displayError && (
          <div className="error-banner error-banner-flex" role="alert">
            <div>
              <strong>Error:</strong> {displayError}
            </div>
            {!localError && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleRun}
                disabled={loading}
              >
                Retry
              </button>
            )}
          </div>
        )}
      </section>

      {!benchmarkData && !loading && !displayError && (
        <section className="panel empty-benchmark-state">
          <h2>Ready to Run Reproducible Benchmarks</h2>
          <p className="muted-text">
            Adjust resource counts or INR budget scaling values above and click <strong>Run Benchmark Suite</strong> to compare Greedy heuristic runtime, O(n·B) DP scaling, and exact Brute Force verification.
          </p>
        </section>
      )}

      {benchmarkData && (
        <>
          <section className="panel">
            <div className="comparison-banner">
              <div className="banner-stat">
                <span className="banner-label">Scenarios Tested</span>
                <span className="banner-value">{comparisons.length}</span>
              </div>
              <div className="banner-stat">
                <span className="banner-label">Largest Capacity Gap</span>
                <span className="banner-value">
                  {maxGapRow
                    ? `+${maxGapRow.capacityGap} CU (${formatImprovementPercent(maxGapRow.percentageImprovement)})`
                    : '—'}
                </span>
              </div>
              <div className="banner-stat">
                <span className="banner-label">Seed / Repetitions</span>
                <span className="banner-value">
                  {benchmarkData.metadata.seed} / {benchmarkData.metadata.repetitions}x (median)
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
              <CapacityComparisonChart rows={datasetRows} />
              <BudgetScalingChart rows={budgetRows} />
              <ResourceRuntimeChart rows={countScalingRows} />
            </div>
          </section>

          <section className="panel">
            <h2 id="benchmark-table-heading">Scenario Results Table</h2>
            <p className="muted-text benchmark-footnote">
              Runtime measurements depend on host hardware and runtime environment; DP runtime grows linearly with integer budget B (<code>O(n·B)</code>).
            </p>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="benchmark-table-heading"
              className="table-wrap sticky-table-wrap"
            >
              <table className="data-table">
                <caption className="visually-hidden">
                  Benchmark scenario comparison of Greedy, 0/1 Knapsack DP, and Brute Force capacity and median execution times
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Scenario</th>
                    <th scope="col">n</th>
                    <th scope="col">Budget (₹)</th>
                    <th scope="col">Greedy Cap</th>
                    <th scope="col">DP Cap</th>
                    <th scope="col">Capacity Gap</th>
                    <th scope="col">Greedy Time</th>
                    <th scope="col">DP Time</th>
                    <th scope="col">Brute Force Time</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.map((row) => (
                    <tr key={row.scenarioId}>
                      <th scope="row">{row.label}</th>
                      <td className="mono">{row.resourceCount}</td>
                      <td className="mono">{formatCurrencyINR(row.budget)}</td>
                      <td className="mono">{row.greedyCapacity} CU</td>
                      <td className="mono strong">{row.dpCapacity} CU</td>
                      <td className="mono gap-cell">
                        +{row.capacityGap} CU ({formatImprovementPercent(row.percentageImprovement)})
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
