import React, { useEffect, useState } from 'react';
import { fetchHealth, runBenchmark, runOptimize } from './api';
import { PRESETS } from './presets';
import OptimizerTab from './components/OptimizerTab';
import BenchmarkTab from './components/BenchmarkTab';
import ComplexityTab from './components/ComplexityTab';

export default function App() {
  const [activeTab, setActiveTab] = useState('optimizer');
  const [health, setHealth] = useState({ status: 'checking' });

  const defaultPreset = PRESETS[0];
  const [budget, setBudget] = useState(String(defaultPreset.budget));
  const [campaigns, setCampaigns] = useState(
    defaultPreset.campaigns.map((c) => ({ ...c }))
  );
  const [optResult, setOptResult] = useState(null);
  const [optLoading, setOptLoading] = useState(false);
  const [optError, setOptError] = useState('');

  const [benchmarkData, setBenchmarkData] = useState(null);
  const [benchLoading, setBenchLoading] = useState(false);
  const [benchError, setBenchError] = useState('');

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) setHealth({ status: 'online', data });
      })
      .catch(() => {
        if (active) setHealth({ status: 'offline' });
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-run initial optimization on mount so the dashboard charts populate immediately
  useEffect(() => {
    runOptimize(
      defaultPreset.budget,
      defaultPreset.campaigns.map((c) => ({ ...c }))
    )
      .then((data) => setOptResult(data))
      .catch(() => {});
  }, []);

  const handleOptimize = async () => {
    setOptError('');

    const parsedBudget = budget === '' ? NaN : Number(budget);
    if (!Number.isInteger(parsedBudget) || parsedBudget < 0) {
      setOptError('Total budget must be a non-negative integer (e.g., 0, 5, 10).');
      return;
    }

    const seenIds = new Set();
    const payloadCampaigns = [];

    for (let i = 0; i < campaigns.length; i += 1) {
      const c = campaigns[i];
      const id = String(c.id ?? '').trim();
      const name = c.name && String(c.name).trim() ? String(c.name).trim() : id;
      const cost = c.cost === '' ? NaN : Number(c.cost);
      const revenue = c.revenue === '' ? NaN : Number(c.revenue);

      if (!id) {
        setOptError(`Campaign row ${i + 1} must have a non-empty ID.`);
        return;
      }
      if (seenIds.has(id)) {
        setOptError(`Duplicate campaign ID found: "${id}". Each campaign ID must be unique.`);
        return;
      }
      seenIds.add(id);

      if (!Number.isInteger(cost) || cost < 0) {
        setOptError(`Campaign "${id}" cost must be a non-negative integer.`);
        return;
      }
      if (!Number.isInteger(revenue) || revenue < 0) {
        setOptError(`Campaign "${id}" revenue must be a non-negative integer.`);
        return;
      }

      payloadCampaigns.push({ id, name, cost, revenue });
    }

    setOptLoading(true);
    try {
      const data = await runOptimize(parsedBudget, payloadCampaigns);
      setOptResult(data);
    } catch (err) {
      setOptError(err.message || 'Optimization failed.');
    } finally {
      setOptLoading(false);
    }
  };

  const handleRunBenchmark = async (config) => {
    setBenchLoading(true);
    setBenchError('');
    try {
      const data = await runBenchmark(config);
      setBenchmarkData(data);
    } catch (err) {
      setBenchError(err.message || 'Benchmark failed.');
    } finally {
      setBenchLoading(false);
    }
  };

  return (
    <div className="dash-shell">
      <aside className="icon-rail" aria-label="Primary navigation">
        <div className="rail-logo" title="AdPack">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="12 2 22 12 12 22 2 12 12 2" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </div>

        <nav className="rail-nav">
          <button
            type="button"
            className={`rail-btn ${activeTab === 'optimizer' ? 'active' : ''}`}
            onClick={() => setActiveTab('optimizer')}
            title="Strategic Budget Optimizer"
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
          </button>

          <button
            type="button"
            className={`rail-btn ${activeTab === 'benchmark' ? 'active' : ''}`}
            onClick={() => setActiveTab('benchmark')}
            title="Benchmark & Scaling"
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
          </button>

          <button
            type="button"
            className={`rail-btn ${activeTab === 'complexity' ? 'active' : ''}`}
            onClick={() => setActiveTab('complexity')}
            title="Complexity & Trade-offs"
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="13" y2="17" />
            </svg>
          </button>
        </nav>
      </aside>

      <div className="dash-main">
        <header className="dash-topbar">
          <div>
            <h1>Strategic Budget Optimization</h1>
            <p className="subtitle">
              AdPack Allocator &bull; Budget: <span className="accent-cyan">{budget || 0}</span> &bull;{' '}
              {campaigns.length} Campaigns &bull; 0/1 Knapsack DP vs. Greedy
            </p>
          </div>

          <div className="topbar-right">
            <div className="top-tabs">
              <button
                type="button"
                className={`pill-tab ${activeTab === 'optimizer' ? 'active' : ''}`}
                onClick={() => setActiveTab('optimizer')}
              >
                Optimizer
              </button>
              <button
                type="button"
                className={`pill-tab ${activeTab === 'benchmark' ? 'active' : ''}`}
                onClick={() => setActiveTab('benchmark')}
              >
                Benchmarks
              </button>
              <button
                type="button"
                className={`pill-tab ${activeTab === 'complexity' ? 'active' : ''}`}
                onClick={() => setActiveTab('complexity')}
              >
                Complexity
              </button>
            </div>

            <div className={`health-pill ${health.status}`}>
              <span className="status-dot" />
              {health.status === 'online'
                ? `API Online (BF ≤ ${health.data?.bruteForceMaxCampaigns ?? 20})`
                : health.status === 'checking'
                ? 'Checking API...'
                : 'API Offline'}
            </div>
          </div>
        </header>

        <main className="dash-content">
          {activeTab === 'optimizer' && (
            <OptimizerTab
              budget={budget}
              setBudget={setBudget}
              campaigns={campaigns}
              setCampaigns={setCampaigns}
              result={optResult}
              loading={optLoading}
              error={optError}
              onOptimize={handleOptimize}
            />
          )}

          {activeTab === 'benchmark' && (
            <BenchmarkTab
              benchmarkData={benchmarkData}
              loading={benchLoading}
              error={benchError}
              onRunBenchmark={handleRunBenchmark}
            />
          )}

          {activeTab === 'complexity' && <ComplexityTab />}
        </main>
      </div>
    </div>
  );
}
