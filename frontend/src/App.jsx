import React, { useEffect, useRef, useState } from 'react';
import { fetchHealth, runBenchmark, runOptimize } from './api';
import { formatCurrencyINR } from './formatters';
import { PRESETS } from './presets';
import {
  buildOptimizationSignature,
  validateOptimizationForm,
} from './validation';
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
  const [lastOptimizedSignature, setLastOptimizedSignature] = useState(null);
  const [optLoading, setOptLoading] = useState(false);
  const [optError, setOptError] = useState('');

  const [benchmarkData, setBenchmarkData] = useState(null);
  const [benchLoading, setBenchLoading] = useState(false);
  const [benchError, setBenchError] = useState('');

  const isMountedRef = useRef(true);
  const healthSeqRef = useRef(0);
  const healthAbortRef = useRef(null);
  const optSeqRef = useRef(0);
  const optAbortRef = useRef(null);
  const benchSeqRef = useRef(0);
  const benchAbortRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      healthAbortRef.current?.abort();
      optAbortRef.current?.abort();
      benchAbortRef.current?.abort();
    };
  }, []);

  const checkHealth = () => {
    healthAbortRef.current?.abort();
    const controller = new AbortController();
    healthAbortRef.current = controller;
    const seq = ++healthSeqRef.current;

    setHealth((prev) => (prev.status === 'checking' ? prev : { status: 'checking' }));
    return fetchHealth({ signal: controller.signal })
      .then((data) => {
        if (!isMountedRef.current || seq !== healthSeqRef.current) return;
        setHealth({ status: 'online', data });
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || !isMountedRef.current || seq !== healthSeqRef.current) {
          return;
        }
        setHealth({ status: 'offline' });
      });
  };

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const seq = ++healthSeqRef.current;

    fetchHealth({ signal: controller.signal })
      .then((data) => {
        if (active && isMountedRef.current && seq === healthSeqRef.current) {
          setHealth({ status: 'online', data });
        }
      })
      .catch((err) => {
        if (
          err?.name !== 'AbortError' &&
          active &&
          isMountedRef.current &&
          seq === healthSeqRef.current
        ) {
          setHealth({ status: 'offline' });
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const initialSig = buildOptimizationSignature(
      defaultPreset.budget,
      defaultPreset.currentDeploymentCost,
      defaultPreset.resources
    );
    const initial = validateOptimizationForm(
      defaultPreset.budget,
      defaultPreset.resources,
      defaultPreset.currentDeploymentCost
    );
    if (!initial.ok) return undefined;

    let active = true;
    const controller = new AbortController();
    optAbortRef.current = controller;
    const seq = ++optSeqRef.current;

    runOptimize(initial.budget, initial.resources, initial.currentDeploymentCost, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!active || !isMountedRef.current || seq !== optSeqRef.current) return;
        setOptResult(data);
        setLastOptimizedSignature(initialSig);
      })
      .catch(() => {});

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleOptimize = async () => {
    setOptError('');

    const submittedSig = buildOptimizationSignature(
      budget,
      currentDeploymentCost,
      resources
    );
    const validation = validateOptimizationForm(
      budget,
      resources,
      currentDeploymentCost
    );
    if (!validation.ok) {
      setOptError(validation.error);
      return;
    }

    optAbortRef.current?.abort();
    const controller = new AbortController();
    optAbortRef.current = controller;
    const seq = ++optSeqRef.current;

    setOptLoading(true);
    try {
      const data = await runOptimize(
        validation.budget,
        validation.resources,
        validation.currentDeploymentCost,
        { signal: controller.signal }
      );
      if (!isMountedRef.current || seq !== optSeqRef.current) return;
      setOptResult(data);
      setLastOptimizedSignature(submittedSig);
    } catch (err) {
      if (err?.name === 'AbortError' || !isMountedRef.current || seq !== optSeqRef.current) {
        return;
      }
      setOptError(err.message || 'Optimization failed.');
    } finally {
      if (isMountedRef.current && seq === optSeqRef.current) {
        setOptLoading(false);
      }
    }
  };

  const handleRunBenchmark = async (config) => {
    benchAbortRef.current?.abort();
    const controller = new AbortController();
    benchAbortRef.current = controller;
    const seq = ++benchSeqRef.current;

    setBenchLoading(true);
    setBenchError('');
    try {
      const data = await runBenchmark(config, { signal: controller.signal });
      if (!isMountedRef.current || seq !== benchSeqRef.current) return;
      setBenchmarkData(data);
    } catch (err) {
      if (err?.name === 'AbortError' || !isMountedRef.current || seq !== benchSeqRef.current) {
        return;
      }
      setBenchError(err.message || 'Benchmark failed.');
    } finally {
      if (isMountedRef.current && seq === benchSeqRef.current) {
        setBenchLoading(false);
      }
    }
  };

  const handleRecoverFromError = () => {
    setOptResult(null);
    setLastOptimizedSignature(null);
    setOptError('');
    setBenchmarkData(null);
    setBenchError('');
    setActiveTab('optimizer');
  };

  const currentOptSignature = buildOptimizationSignature(
    budget,
    currentDeploymentCost,
    resources
  );
  const isResultStale =
    Boolean(optResult) && lastOptimizedSignature !== currentOptSignature;

  return (
    <div className="dash-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to content
      </a>

      <aside className="icon-rail" aria-label="Primary">
        <div className="rail-logo" title="CloudWise">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
          </svg>
        </div>

        <nav className="rail-nav" aria-label="Sections">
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

            <div className={`health-pill ${health.status}`} role="status" aria-live="polite">
              <span className="status-dot" aria-hidden="true" />
              {health.status === 'online'
                ? `API Online (BF ≤ ${health.data?.bruteForceMaxResources ?? 20})`
                : health.status === 'checking'
                ? 'Checking API...'
                : 'API Offline'}
              {health.status === 'offline' && (
                <button
                  type="button"
                  className="health-retry-btn"
                  onClick={checkHealth}
                  aria-label="Retry API health check"
                >
                  Retry
                </button>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="dash-content" tabIndex={-1}>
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
                isResultStale={isResultStale}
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
