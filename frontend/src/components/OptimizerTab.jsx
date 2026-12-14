import React, { useState } from 'react';
import {
  formatCurrencyINR,
  formatEstimatedSavings,
  formatImprovementPercent,
} from '../formatters';
import {
  CATEGORY_OPTIONS,
  PRESETS,
  PROVIDER_OPTIONS,
  generateRandomResources,
} from '../presets';

function ResourceEfficiencyChart({ resources, result }) {
  const width = 560;
  const height = 195;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const dpIds = new Set(result?.dp?.selectedResourceIds || []);
  const greedyIds = new Set(result?.greedy?.selectedResourceIds || []);

  const parsed = resources.map((r) => {
    const rawCost = Number(r.monthlyCost);
    const rawCap = Number(r.capacity);
    const monthlyCost = Number.isFinite(rawCost) && rawCost > 0 ? rawCost : 0;
    const capacity = Number.isFinite(rawCap) && rawCap > 0 ? rawCap : 0;
    const ratio = monthlyCost > 0 ? capacity / monthlyCost : 0;
    const inDp = dpIds.has(r.id);
    const inGreedy = greedyIds.has(r.id);
    return { ...r, monthlyCost, capacity, ratio, inDp, inGreedy };
  });

  const maxCost = Math.max(...parsed.map((r) => r.monthlyCost), 1000);
  const maxCap = Math.max(...parsed.map((r) => r.capacity), 10);
  const maxRatio = Math.max(...parsed.map((r) => r.ratio), 0.001);

  const coordCounts = new Map();
  parsed.forEach((r) => {
    const key = `${r.monthlyCost}:${r.capacity}`;
    coordCounts.set(key, (coordCounts.get(key) || 0) + 1);
  });
  const coordSeen = new Map();

  return (
    <div className="bento-card">
      <div className="bento-card-head">
        <div>
          <h3>Resource Efficiency</h3>
          <span className="card-sub">Monthly Cost (₹) vs. Capacity Units (Bubble Size = CU/₹)</span>
        </div>
        <div className="legend-inline">
          <span><i className="dot dp-dot" /> DP Selected</span>
          <span><i className="dot greedy-dot" /> Greedy Only</span>
          <span><i className="dot muted-dot" /> Unselected</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Resource Efficiency Scatter Plot">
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

        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={width - padRight}
          y2={padTop + 14}
          stroke="#a1a1aa"
          strokeOpacity="0.6"
          strokeWidth="1.5"
        />

        {parsed.map((r, i) => {
          const key = `${r.monthlyCost}:${r.capacity}`;
          const totalAtCoord = coordCounts.get(key) || 1;
          const idxAtCoord = coordSeen.get(key) || 0;
          coordSeen.set(key, idxAtCoord + 1);

          const offsetX = totalAtCoord > 1 ? (idxAtCoord - (totalAtCoord - 1) / 2) * 26 : 0;
          const x = padLeft + (r.monthlyCost / maxCost) * (plotW - 24) + 12 + offsetX;
          const y = padTop + plotH - (r.capacity / maxCap) * (plotH - 14) - 4;
          const radius = 6 + (r.ratio / maxRatio) * 9;

          let fill = '#d4d4d8';
          let stroke = '#a1a1aa';
          if (r.inDp) {
            fill = '#18181b';
            stroke = '#18181b';
          } else if (r.inGreedy) {
            fill = '#a1a1aa';
            stroke = '#52525b';
          }

          return (
            <g key={r._uid || `${r.id}-${i}`}>
              <circle
                cx={x}
                cy={y}
                r={radius}
                fill={fill}
                fillOpacity="0.9"
                stroke={stroke}
                strokeWidth="1.5"
              />
              {parsed.length <= 14 && (
                <text
                  x={x}
                  y={y - radius - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#18181b"
                >
                  {r.id}
                </text>
              )}
            </g>
          );
        })}

        <text x={padLeft - 6} y={padTop + 10} textAnchor="end" fontSize="10" fill="#71717a">
          {maxCap} CU
        </text>
        <text x={padLeft - 6} y={padTop + plotH} textAnchor="end" fontSize="10" fill="#71717a">
          0
        </text>
        <text x={width / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="#71717a">
          Monthly Cost (Max: {formatCurrencyINR(maxCost)})
        </text>
      </svg>
    </div>
  );
}

function CapacityComparisonChart({ result }) {
  if (!result) {
    return (
      <div className="bento-card">
        <h3>Capacity Modeling</h3>
        <p className="muted-text">Run optimization to compare algorithm capacity outcomes.</p>
      </div>
    );
  }

  const entries = [
    { key: 'greedy', label: 'Greedy', cap: result.greedy.totalCapacity, color: '#a1a1aa' },
    { key: 'dp', label: '0/1 DP', cap: result.dp.totalCapacity, color: '#18181b' },
  ];
  if (result.bruteForceAvailable && result.bruteForce) {
    entries.push({
      key: 'bf',
      label: 'Brute Force',
      cap: result.bruteForce.totalCapacity,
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
  const maxCap = Math.max(...entries.map((e) => e.cap), 1);
  const colW = plotW / entries.length;
  const barW = Math.min(34, colW * 0.5);

  const linePts = entries
    .map((e, i) => {
      const cx = padLeft + colW * i + colW / 2;
      const y = padTop + plotH - (e.cap / maxCap) * plotH;
      return `${cx},${y}`;
    })
    .join(' ');

  return (
    <div className="bento-card">
      <div className="bento-card-head">
        <div>
          <h3>Capacity Modeling</h3>
          <span className="card-sub">Capacity Units by Algorithm</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Capacity Modeling Chart">
        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#d4d4d8" />
        <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#d4d4d8" />

        {entries.map((e, i) => {
          const cx = padLeft + colW * i + colW / 2;
          const barH = (e.cap / maxCap) * plotH;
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
                {e.cap}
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
          {maxCap}
        </text>
        <text x={padLeft - 5} y={padTop + plotH} textAnchor="end" fontSize="9" fill="#71717a">
          0
        </text>
      </svg>
    </div>
  );
}

function BudgetUtilizationChart({ result }) {
  if (!result) {
    return (
      <div className="bento-card">
        <h3>Budget Utilization</h3>
        <p className="muted-text">Utilization curve appears after optimization.</p>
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
          <h3>Budget Utilization</h3>
          <span className="card-sub">Monthly Budget Share (%)</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="svg-chart" role="img" aria-label="Budget Utilization Chart">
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
          Budget B = {formatCurrencyINR(result.budget)}
        </text>
      </svg>
    </div>
  );
}

function AlgorithmComparisonTable({ result, isStale = false, loading }) {
  return (
    <div className={`bento-card ${result && isStale ? 'is-stale' : ''}`}>
      <div className="bento-card-head">
        <div>
          <h3 id="algo-compare-heading">Algorithm Comparison</h3>
          <span className="card-sub">
            {result && isStale
              ? 'Outdated results from previous inputs — click Optimize to recalculate'
              : 'Side-by-side allocation, cost, capacity, utilization, and execution time'}
          </span>
        </div>
        {result && isStale && <span className="stale-pill">Outdated</span>}
      </div>

      {loading && (
        <div className="loading-row">
          <progress aria-label="Running optimization algorithms" />
          <span className="muted-text">Running optimization across algorithms...</span>
        </div>
      )}

      {!result ? (
        <p className="muted-text">
          Run optimization to compare 0/1 Knapsack DP, Greedy Heuristic, and Brute Force side by side.
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="algo-compare-heading"
          className="table-wrap sticky-table-wrap"
        >
          <table className="data-table compare-table">
            <caption className="visually-hidden">
              Comparison of 0/1 Knapsack DP, Greedy Heuristic, and Brute Force optimization metrics
            </caption>
            <thead>
              <tr>
                <th scope="col">Algorithm</th>
                <th scope="col">Status</th>
                <th scope="col">Selected</th>
                <th scope="col">Monthly Cost</th>
                <th scope="col">Capacity</th>
                <th scope="col">Unused Budget</th>
                <th scope="col">Utilization</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              <tr className="compare-row-optimal">
                <th scope="row">0/1 Knapsack DP</th>
                <td><span className="status-tag tag-optimal">Optimal</span></td>
                <td className="mono">{result.dp.selectedResources.length}</td>
                <td className="mono">{formatCurrencyINR(result.dp.totalCost)}</td>
                <td className="mono strong">{result.dp.totalCapacity} CU</td>
                <td className="mono">{formatCurrencyINR(result.dp.unusedBudget)}</td>
                <td className="mono">{result.dp.budgetUtilization}%</td>
                <td className="mono">{result.dp.executionTimeMs} ms</td>
              </tr>
              <tr>
                <th scope="row">Greedy Heuristic</th>
                <td><span className="status-tag tag-heuristic">Heuristic</span></td>
                <td className="mono">{result.greedy.selectedResources.length}</td>
                <td className="mono">{formatCurrencyINR(result.greedy.totalCost)}</td>
                <td className="mono">{result.greedy.totalCapacity} CU</td>
                <td className="mono">{formatCurrencyINR(result.greedy.unusedBudget)}</td>
                <td className="mono">{result.greedy.budgetUtilization}%</td>
                <td className="mono">{result.greedy.executionTimeMs} ms</td>
              </tr>
              <tr>
                <th scope="row">Brute Force</th>
                <td>
                  {result.bruteForceAvailable && result.bruteForce ? (
                    <span className="status-tag tag-exact">Exact Check</span>
                  ) : (
                    <span className="status-tag tag-skipped">Skipped (n &gt; 20)</span>
                  )}
                </td>
                <td className="mono">
                  {result.bruteForceAvailable && result.bruteForce
                    ? result.bruteForce.selectedResources.length
                    : '—'}
                </td>
                <td className="mono">
                  {result.bruteForceAvailable && result.bruteForce
                    ? formatCurrencyINR(result.bruteForce.totalCost)
                    : '—'}
                </td>
                <td className="mono">
                  {result.bruteForceAvailable && result.bruteForce
                    ? `${result.bruteForce.totalCapacity} CU`
                    : '—'}
                </td>
                <td className="mono">
                  {result.bruteForceAvailable && result.bruteForce
                    ? formatCurrencyINR(result.bruteForce.unusedBudget)
                    : '—'}
                </td>
                <td className="mono">
                  {result.bruteForceAvailable && result.bruteForce
                    ? `${result.bruteForce.budgetUtilization}%`
                    : '—'}
                </td>
                <td className="mono">
                  {result.bruteForceAvailable && result.bruteForce
                    ? `${result.bruteForce.executionTimeMs} ms`
                    : 'Skipped'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function OptimizerTab({
  budget,
  setBudget,
  currentDeploymentCost,
  setCurrentDeploymentCost,
  resources,
  setResources,
  attachRowKeys,
  result,
  isResultStale = false,
  loading,
  error,
  onOptimize,
}) {
  const [activePresetKey, setActivePresetKey] = useState(PRESETS[0].key);

  const activePreset = PRESETS.find((p) => p.key === activePresetKey) || null;
  const hasFreshResult = Boolean(result) && !isResultStale;
  const dpSelectedSet = new Set(hasFreshResult ? result.dp?.selectedResourceIds || [] : []);
  const greedySelectedSet = new Set(hasFreshResult ? result.greedy?.selectedResourceIds || [] : []);

  const applyPreset = (preset) => {
    setActivePresetKey(preset.key);
    setBudget(String(preset.budget));
    setCurrentDeploymentCost(
      preset.currentDeploymentCost !== undefined && preset.currentDeploymentCost !== null
        ? String(preset.currentDeploymentCost)
        : ''
    );
    setResources(attachRowKeys(preset.resources));
  };

  const applyRandom = (count) => {
    setActivePresetKey(null);
    const pack = generateRandomResources(count);
    setBudget(String(pack.budget));
    setCurrentDeploymentCost('');
    setResources(attachRowKeys(pack.resources));
  };

  const addResource = () => {
    setActivePresetKey(null);
    const usedIds = new Set(resources.map((r) => String(r.id || '').trim()));
    let nextNum = resources.length + 1;
    while (usedIds.has(`res-${nextNum}`)) {
      nextNum += 1;
    }
    setResources([
      ...resources,
      ...attachRowKeys([
        {
          id: `res-${nextNum}`,
          name: `Cloud Node ${nextNum}`,
          provider: 'AWS',
          category: 'compute',
          monthlyCost: 5000,
          capacity: 15,
        },
      ]),
    ]);
  };

  const updateResource = (index, field, value) => {
    setActivePresetKey(null);
    setResources(
      resources.map((r, idx) => (idx === index ? { ...r, [field]: value } : r))
    );
  };

  const removeResource = (index) => {
    setActivePresetKey(null);
    setResources(resources.filter((_, idx) => idx !== index));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onOptimize();
  };

  const savingsInfo = result
    ? formatEstimatedSavings(result.dp.estimatedSavings)
    : null;
  const parsedBudgetValid =
    budget !== '' && Number.isFinite(Number(budget)) && Number(budget) >= 0;
  const budgetCardDisplay = parsedBudgetValid
    ? formatCurrencyINR(Number(budget))
    : '₹0';

  return (
    <div className="optimizer-stack">
      <section className="kpi-strip" aria-label="Optimization KPI overview">
        <div className="kpi-card">
          <span className="kpi-card-label">Monthly Budget</span>
          <strong className="kpi-card-value">{budgetCardDisplay}</strong>
          <span className="kpi-card-sub">{resources.length} optional resources configured</span>
        </div>
        <div className={`kpi-card ${result && isResultStale ? 'is-stale' : ''}`}>
          <span className="kpi-card-label">
            DP Recommended Cost {result && isResultStale ? '(Outdated)' : ''}
          </span>
          <strong className="kpi-card-value">
            {result ? formatCurrencyINR(result.dp.totalCost) : '—'}
          </strong>
          <span className="kpi-card-sub">
            {result
              ? isResultStale
                ? `Previous run (${result.dp.budgetUtilization}% utilized)`
                : `${result.dp.budgetUtilization}% of budget utilized`
              : loading
              ? 'Calculating...'
              : 'Run optimization'}
          </span>
        </div>
        <div className={`kpi-card kpi-card-emphasis ${result && isResultStale ? 'is-stale' : ''}`}>
          <span className="kpi-card-label">
            Optimal Capacity Units {result && isResultStale ? '(Outdated)' : ''}
          </span>
          <strong className="kpi-card-value">
            {result ? `${result.dp.totalCapacity} CU` : '—'}
          </strong>
          <span className="kpi-card-sub">
            {result
              ? isResultStale
                ? 'Inputs changed — recalculate to update'
                : `${result.dp.selectedResources.length} of ${result.resourceCount} selected (${formatImprovementPercent(result.comparison.percentageImprovement, { prefix: '+', suffix: 'vs Greedy' })})`
              : loading
              ? 'Evaluating combinations...'
              : 'User-defined capacity'}
          </span>
        </div>
        <div className={`kpi-card ${result && isResultStale ? 'is-stale' : ''}`}>
          <span className="kpi-card-label">
            Unused Budget {result && isResultStale ? '(Outdated)' : ''}
          </span>
          <strong className="kpi-card-value">
            {result ? formatCurrencyINR(result.dp.unusedBudget) : '—'}
          </strong>
          <span className="kpi-card-sub">
            {result ? 'Unallocated INR (not savings)' : 'Available after allocation'}
          </span>
        </div>
      </section>

      {result && isResultStale && (
        <div className="stale-banner" role="status" data-stale-notice="true">
          <span>
            <strong>Results outdated:</strong> Inputs or preset selection changed since the last optimization run. Click <strong>Optimize Cloud Resources</strong> to compute allocations for your current inputs.
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onOptimize}
            disabled={loading}
          >
            {loading ? 'Optimizing...' : 'Recalculate'}
          </button>
        </div>
      )}

      <div className="bento-grid">
      {/* LEFT COLUMN: Budget & Independent Optional Resources */}
      <section className="bento-col-left bento-card">
        <div className="bento-card-head">
          <div>
            <h3>Resource Allocation</h3>
            <span className="card-sub">Monthly Budget &amp; Optional Nodes</span>
          </div>
        </div>

        <div className="hero-metric-box">
          <div className="hero-number">
            {result
              ? `${result.dp.totalCapacity} CU`
              : budget !== '' && Number.isFinite(Number(budget))
              ? formatCurrencyINR(Number(budget))
              : '₹0'}
            <span className="hero-unit">
              {result ? 'DP Capacity Units' : 'Monthly Budget'}
            </span>
          </div>
          <div className="hero-subrow">
            <span className="accent-cyan">
              Spend:{' '}
              {result
                ? `${formatCurrencyINR(result.dp.totalCost)} / ${formatCurrencyINR(result.budget)}`
                : budget !== '' && Number.isFinite(Number(budget))
                ? formatCurrencyINR(Number(budget))
                : '₹0'}
            </span>
            <span className="accent-green">
              {result
                ? formatImprovementPercent(result.comparison.percentageImprovement, {
                    prefix: '+',
                    suffix: 'vs Greedy',
                  })
                : `${resources.length} nodes`}
            </span>
          </div>
        </div>

        <div className="preset-grid">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className={`btn btn-sm ${activePresetKey === preset.key ? 'btn-primary' : 'btn-secondary'}`}
              title={preset.description}
              aria-pressed={activePresetKey === preset.key}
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

        {activePreset && (
          <p className="preset-active-note">
            <strong>{activePreset.label}:</strong> {activePreset.description}
          </p>
        )}

        <p className="muted-text preset-disclaimer">
          Presets use <strong>illustrative sample INR pricing</strong> and user-defined integer Capacity Units (independent 0/1 optional resources).
        </p>

        <form onSubmit={handleSubmit} noValidate className="left-form">
          <div className="budget-inline">
            <label className="field-label" htmlFor="budget-input">
              Monthly Budget (₹)
            </label>
            <input
              id="budget-input"
              type="number"
              min="0"
              step="1"
              className="input-control budget-input"
              value={budget}
              onChange={(e) => {
                setActivePresetKey(null);
                setBudget(e.target.value);
              }}
            />
          </div>

          <div className="budget-inline">
            <label className="field-label" htmlFor="baseline-cost-input">
              Current Spend (₹, opt.)
            </label>
            <input
              id="baseline-cost-input"
              type="number"
              min="0"
              step="1"
              placeholder="Optional"
              className="input-control budget-input"
              value={currentDeploymentCost}
              onChange={(e) => {
                setActivePresetKey(null);
                setCurrentDeploymentCost(e.target.value);
              }}
            />
          </div>

          <div className="resource-list-header">
            <span>Resources ({resources.length})</span>
            <div className="mini-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={addResource}>
                + Add
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setActivePresetKey(null);
                  setResources([]);
                }}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="resource-scroll">
            {resources.length === 0 ? (
              <p className="muted-text empty-pad">
                No resources configured. Add one or choose an illustrative preset above.
              </p>
            ) : (
              resources.map((r, index) => {
                const costNum = Number(r.monthlyCost);
                const capNum = Number(r.capacity);
                const ratioDisplay =
                  r.monthlyCost !== '' &&
                  r.capacity !== '' &&
                  Number.isFinite(costNum) &&
                  Number.isFinite(capNum) &&
                  costNum > 0 &&
                  capNum >= 0
                    ? ((capNum / costNum) * 1000).toFixed(2)
                    : '—';

                const trimmedId = typeof r.id === 'string' ? r.id.trim() : '';
                const inDp = hasFreshResult && trimmedId && dpSelectedSet.has(trimmedId);
                const inGreedy = hasFreshResult && trimmedId && greedySelectedSet.has(trimmedId);
                const rowStateClass = inDp
                  ? 'is-dp-selected'
                  : inGreedy
                  ? 'is-greedy-only'
                  : '';
                const statusLabel = !hasFreshResult
                  ? null
                  : inDp && inGreedy
                  ? { text: 'DP + Greedy', cls: 'pill-dp' }
                  : inDp
                  ? { text: 'Selected (DP)', cls: 'pill-dp' }
                  : inGreedy
                  ? { text: 'Greedy Only', cls: 'pill-greedy' }
                  : { text: 'Unselected', cls: 'pill-unselected' };

                return (
                <div key={r._uid || index} className={`resource-row-card ${rowStateClass}`}>
                  <div className="row-top">
                    <input
                      type="text"
                      className="input-control id-input"
                      value={r.id}
                      onChange={(e) => updateResource(index, 'id', e.target.value)}
                      placeholder="ID"
                      aria-label={`Resource ${index + 1} ID`}
                    />
                    <input
                      type="text"
                      className="input-control"
                      value={r.name ?? ''}
                      onChange={(e) => updateResource(index, 'name', e.target.value)}
                      placeholder="Name"
                      aria-label={`Resource ${index + 1} Name`}
                    />
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm btn-icon-del"
                      onClick={() => removeResource(index)}
                      title="Delete resource"
                      aria-label={`Delete resource ${r.id || index + 1}`}
                    >
                      &times;
                    </button>
                  </div>

                  {statusLabel && (
                    <div className="row-status-line">
                      <span className={`resource-status-pill ${statusLabel.cls}`}>
                        {statusLabel.text}
                      </span>
                    </div>
                  )}

                  <div className="row-meta">
                    <label>
                      Provider
                      <select
                        className="input-control"
                        value={r.provider || 'AWS'}
                        onChange={(e) => updateResource(index, 'provider', e.target.value)}
                      >
                        {PROVIDER_OPTIONS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Category
                      <select
                        className="input-control"
                        value={r.category || 'compute'}
                        onChange={(e) => updateResource(index, 'category', e.target.value)}
                      >
                        {CATEGORY_OPTIONS.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="row-bottom">
                    <label>
                      Monthly Cost (₹)
                      <input
                        type="number"
                        min="1"
                        step="1"
                        className="input-control"
                        value={r.monthlyCost}
                        onChange={(e) => updateResource(index, 'monthlyCost', e.target.value)}
                      />
                    </label>
                    <label>
                      Capacity Units
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="input-control"
                        value={r.capacity}
                        onChange={(e) => updateResource(index, 'capacity', e.target.value)}
                      />
                    </label>
                    <div className="ratio-chip">
                      <span>CU / ₹1k</span>
                      <strong>{ratioDisplay}</strong>
                    </div>
                  </div>
                </div>
                );
              })
            )}
          </div>

          {error && (
            <div className="error-banner error-banner-flex" role="alert">
              <div>
                <strong>Validation / API Error:</strong> {error}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOptimize}
                disabled={loading}
              >
                Retry
              </button>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Optimizing...' : 'Optimize Cloud Resources'}
          </button>
        </form>
      </section>

      {/* CENTER COLUMN: Scatter Plot + Capacity/Utilization Charts + 3-Algo Table */}
      <section className="bento-col-center">
        <ResourceEfficiencyChart resources={resources} result={hasFreshResult ? result : null} />

        <div className="center-bottom-grid">
          <CapacityComparisonChart result={result} />
          <BudgetUtilizationChart result={result} />
        </div>

        <AlgorithmComparisonTable result={result} isStale={isResultStale} loading={loading} />
      </section>

      {/* RIGHT COLUMN: Executive Summary & Selected Resources */}
      <aside className="bento-col-right" aria-label="Optimization summary">
        <div className={`bento-card ${result && isResultStale ? 'is-stale' : ''}`}>
          <div className="bento-card-head">
            <div>
              <h3>Executive Summary</h3>
              <span className="card-sub">
                {result && isResultStale
                  ? 'Previous run — recalculate for current inputs'
                  : '0/1 Knapsack DP vs. Greedy Baseline'}
              </span>
            </div>
            {result &&
              (isResultStale ? (
                <span className="stale-pill">Outdated</span>
              ) : (
                <span className="optimal-pill">Optimal</span>
              ))}
          </div>

          {!result ? (
            <p className="muted-text">Click Optimize Cloud Resources to view results.</p>
          ) : (
            <>
              <div className="exec-kpi-pair">
                <div className="exec-kpi dp">
                  <span className="kpi-label">0/1 Knapsack DP</span>
                  <span className="kpi-val">{result.dp.totalCapacity} CU</span>
                  <span className="kpi-sub">
                    {formatCurrencyINR(result.dp.totalCost)} &bull; {result.dp.budgetUtilization}% &bull; {result.dp.executionTimeMs} ms
                  </span>
                </div>
                <div className="exec-kpi greedy">
                  <span className="kpi-label">Greedy Heuristic</span>
                  <span className="kpi-val">{result.greedy.totalCapacity} CU</span>
                  <span className="kpi-sub">
                    {formatCurrencyINR(result.greedy.totalCost)} &bull; {result.greedy.budgetUtilization}% &bull; {result.greedy.executionTimeMs} ms
                  </span>
                </div>
              </div>

              <div className={`savings-card ${savingsInfo.tone}`}>
                <div className="savings-head">
                  <span className="savings-label">{savingsInfo.label}</span>
                  <strong className="savings-value">{savingsInfo.value}</strong>
                </div>
                <p className="savings-detail">{savingsInfo.detail}</p>
              </div>

              <div className="exec-callout">
                <div className="callout-title">
                  Capacity Gap: +{result.comparison.capacityDifference} CU (DP{' '}
                  {formatImprovementPercent(result.comparison.percentageImprovement, { prefix: '+' })} | Shortfall{' '}
                  {formatImprovementPercent(result.comparison.greedyShortfallPercentage)})
                </div>
                <p>
                  DP spent <strong>{formatCurrencyINR(result.dp.totalCost)}</strong> (unused:{' '}
                  <strong>{formatCurrencyINR(result.dp.unusedBudget)}</strong>). Greedy spent{' '}
                  <strong>{formatCurrencyINR(result.greedy.totalCost)}</strong> (unused:{' '}
                  <strong>{formatCurrencyINR(result.greedy.unusedBudget)}</strong>).
                </p>
                <p className="muted-text disclaimer-note">
                  Greedy sorts by capacity-to-cost ratio and can leave budget underutilized on indivisible nodes; DP guarantees maximum user-defined Capacity Units under the 0/1 independent-resource model.
                </p>
              </div>
            </>
          )}
        </div>

        {result && (
          <>
            <div className="bento-card card-optimal">
              <div className="bento-card-head">
                <h3>DP Selected ({result.dp.selectedResources.length})</h3>
                <span className="timing-pill">{result.dp.executionTimeMs} ms</span>
              </div>
              {result.dp.selectedResources.length === 0 ? (
                <p className="muted-text">None selected.</p>
              ) : (
                <ul className="selected-list compact">
                  {result.dp.selectedResources.map((r) => (
                    <li key={r.id} className="selected-item">
                      <span>
                        <strong>{r.id}</strong>{' '}
                        <small className="item-meta">({r.provider} · {r.category})</small>
                      </span>
                      <span className="mono">{formatCurrencyINR(r.monthlyCost)} · {r.capacity} CU</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bento-card">
              <div className="bento-card-head">
                <h3>Greedy Selected ({result.greedy.selectedResources.length})</h3>
                <span className="timing-pill">{result.greedy.executionTimeMs} ms</span>
              </div>
              {result.greedy.selectedResources.length === 0 ? (
                <p className="muted-text">None selected.</p>
              ) : (
                <ul className="selected-list compact">
                  {result.greedy.selectedResources.map((r) => (
                    <li key={r.id} className="selected-item">
                      <span>
                        <strong>{r.id}</strong>{' '}
                        <small className="item-meta">({r.provider} · {r.category})</small>
                      </span>
                      <span className="mono">{formatCurrencyINR(r.monthlyCost)} · {r.capacity} CU</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

              <div className="bento-card">
              <div className="bento-card-head">
                <h3>Brute Force Verification</h3>
                {result.bruteForceAvailable && result.bruteForce ? (
                  <span className="timing-pill">{result.bruteForce.executionTimeMs} ms</span>
                ) : (
                  <span className="status-tag tag-skipped">Skipped</span>
                )}
              </div>
              {result.bruteForceAvailable && result.bruteForce ? (
                <p className="muted-text">
                  Exact optimum verified: <strong>{result.bruteForce.totalCapacity} CU</strong> at{' '}
                  <strong>{formatCurrencyINR(result.bruteForce.totalCost)}</strong> (unused:{' '}
                  {formatCurrencyINR(result.bruteForce.unusedBudget)}, diff:{' '}
                  {result.comparison.bruteForceCapacityDifference} CU).
                </p>
              ) : (
                <div className="notice-box">{result.bruteForceMessage}</div>
              )}
            </div>
          </>
        )}
      </aside>
      </div>
    </div>
  );
}
