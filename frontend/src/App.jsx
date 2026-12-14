import React, { useEffect, useState } from 'react';
import { fetchHealth, runBenchmark, runOptimize } from './api';
import { formatCurrencyINR } from './formatters';
import { PRESETS } from './presets';
import { validateOptimizationForm } from './validation';
import OptimizerTab from './components/OptimizerTab';
import BenchmarkTab from './components/BenchmarkTab';
import ComplexityTab from './components/ComplexityTab';
import ErrorBoundary from './components/ErrorBoundary';

let nextRowUid = 1;
function attachRowKeys(items) {
  return items.map((item) => ({
    ...item,
    _uid: item._uid ?? `row-${nextRowUid++}`,
  }));
}

export default function App() {
  const [activeTab, setActiveTab] = useState('optimizer');
  const [health, setHealth] = useState({ status: 'checking' });

  const defaultPreset = PRESETS[0];
  const [budget, setBudget] = useState(String(defaultPreset.budget));
  const [currentDeploymentCost, setCurrentDeploymentCost] = useState(
    String(defaultPreset.currentDeploymentCost)
  );
  const [resources, setResources] = useState(() =>
    attachRowKeys(defaultPreset.resources)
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

  useEffect(() => {
    const initial = validateOptimizationForm(
      defaultPreset.budget,
      defaultPreset.resources,
      defaultPreset.currentDeploymentCost
    );
    if (!initial.ok) return;

    runOptimize(initial.budget, initial.resources, initial.currentDeploymentCost)
      .then((data) => setOptResult(data))
      .catch(() => {});
  }, []);

  const handleOptimize = async () => {
    setOptError('');

    const validation = validateOptimizationForm(
      budget,
      resources,
      currentDeploymentCost
    );
    if (!validation.ok) {
      setOptError(validation.error);
      return;
    }

    setOptLoading(true);
    try {
      const data = await runOptimize(
        validation.budget,
        validation.resources,
        validation.currentDeploymentCost
      );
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

  const handleRecoverFromError = () => {
    setOptResult(null);
    setOptError('');
    setBenchmarkData(null);
    setBenchError('');
    setActiveTab('optimizer');
  };

  return (
    <div className="dash-shell">
      <aside className="icon-rail" aria-label="Primary navigation">
        <div className="rail-logo" title="CloudWise">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
          </svg>
        </div>

        <nav className="rail-nav" aria-label="Dashboard sections">
          <button
            type="button"
            className={`rail-btn ${activeTab === 'optimizer' ? 'active' : ''}`}
            onClick={() => setActiveTab('optimizer')}
            title="Cloud Resource Optimizer"
            aria-label="Cloud Resource Optimizer"
            aria-current={activeTab === 'optimizer' ? 'page' : undefined}
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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
            aria-label="Benchmark & Scaling"
            aria-current={activeTab === 'benchmark' ? 'page' : undefined}
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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
            aria-label="Complexity & Trade-offs"
            aria-current={activeTab === 'complexity' ? 'page' : undefined}
          >
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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
            <h1>CloudWise — Smart Cloud Resource Cost Optimizer</h1>
            <p className="subtitle">
              Monthly Budget:{' '}
              <span className="accent-cyan">
                {budget !== '' && Number.isFinite(Number(budget))
                  ? formatCurrencyINR(Number(budget))
                  : '₹0'}
              </span>{' '}
              &bull; {resources.length} Optional Resources &bull; 0/1 Knapsack DP vs. Greedy &amp; Brute Force
            </p>
          </div>

          <div className="topbar-right">
            <nav className="top-tabs" aria-label="View switcher">
              <button
                type="button"
                className={`pill-tab ${activeTab === 'optimizer' ? 'active' : ''}`}
                onClick={() => setActiveTab('optimizer')}
                aria-current={activeTab === 'optimizer' ? 'page' : undefined}
              >
                Optimizer
              </button>
              <button
                type="button"
                className={`pill-tab ${activeTab === 'benchmark' ? 'active' : ''}`}
                onClick={() => setActiveTab('benchmark')}
                aria-current={activeTab === 'benchmark' ? 'page' : undefined}
              >
                Benchmarks
              </button>
              <button
                type="button"
                className={`pill-tab ${activeTab === 'complexity' ? 'active' : ''}`}
                onClick={() => setActiveTab('complexity')}
                aria-current={activeTab === 'complexity' ? 'page' : undefined}
              >
                Complexity
              </button>
            </nav>

            <div className={`health-pill ${health.status}`}>
              <span className="status-dot" />
              {health.status === 'online'
                ? `API Online (BF ≤ ${health.data?.bruteForceMaxResources ?? 20})`
                : health.status === 'checking'
                ? 'Checking API...'
                : 'API Offline'}
            </div>
          </div>
        </header>

        <main className="dash-content">
          <ErrorBoundary onReset={handleRecoverFromError}>
            {activeTab === 'optimizer' && (
              <OptimizerTab
                budget={budget}
                setBudget={setBudget}
                currentDeploymentCost={currentDeploymentCost}
                setCurrentDeploymentCost={setCurrentDeploymentCost}
                resources={resources}
                setResources={setResources}
                attachRowKeys={attachRowKeys}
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
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
