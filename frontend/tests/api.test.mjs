import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  runBenchmark,
  runOptimize,
  validateBenchmarkResponse,
  validateOptimizeResponse,
} from '../src/api.js';

function makeValidAlgoResult(overrides = {}) {
  return {
    algorithm: 'dp',
    selectedResources: [
      { id: 'ec2-small', name: 'EC2 Small', provider: 'AWS', category: 'compute', monthlyCost: 5000, capacity: 10 },
    ],
    selectedResourceIds: ['ec2-small'],
    totalCost: 5000,
    totalCapacity: 10,
    unusedBudget: 0,
    budgetUtilization: 100,
    estimatedSavings: null,
    executionTimeMs: 0.25,
    ...overrides,
  };
}

test('validateOptimizeResponse rejects corrupt nested structures and accepts valid responses', () => {
  assert.throws(
    () => validateOptimizeResponse({ dp: {}, greedy: {}, comparison: {} }),
    /missing expected algorithm fields/i
  );

  assert.throws(
    () =>
      validateOptimizeResponse({
        budget: 5000,
        resourceCount: 1,
        bruteForceAvailable: true,
        dp: makeValidAlgoResult(),
        greedy: makeValidAlgoResult({ algorithm: 'greedy' }),
        bruteForce: null,
        comparison: { capacityDifference: 0 },
      }),
    /Brute Force/i
  );

  const valid = validateOptimizeResponse({
    budget: 5000,
    resourceCount: 25,
    bruteForceAvailable: false,
    dp: makeValidAlgoResult(),
    greedy: makeValidAlgoResult({ algorithm: 'greedy' }),
    bruteForce: null,
    comparison: { capacityDifference: 0 },
  });
  assert.equal(valid.budget, 5000);
});

test('validateBenchmarkResponse rejects invalid nested rows and accepts valid skipped/unskipped rows', () => {
  assert.throws(
    () => validateBenchmarkResponse({ metadata: {}, comparisons: [{}] }),
    /missing expected comparison fields/i
  );

  assert.throws(
    () =>
      validateBenchmarkResponse({
        metadata: { seed: 20261211, repetitions: 15, bruteForceBenchmarkCap: 15 },
        comparisons: [
          {
            scenarioId: 's1',
            label: 'S1',
            resourceCount: 10,
            budget: 1000,
            greedyCapacity: 10,
            dpCapacity: 10,
            capacityGap: 0,
            greedyTimeMs: 0.01,
            dpTimeMs: 0.05,
            bruteForceSkipped: false,
            bruteForceTimeMs: null,
          },
        ],
      }),
    /invalid scenario comparison rows/i
  );

  const valid = validateBenchmarkResponse({
    metadata: { seed: 20261211, repetitions: 15, bruteForceBenchmarkCap: 15 },
    comparisons: [
      {
        scenarioId: 's2',
        label: 'S2',
        resourceCount: 20,
        budget: 1000,
        greedyCapacity: 10,
        dpCapacity: 10,
        capacityGap: 0,
        greedyTimeMs: 0.01,
        dpTimeMs: 0.05,
        bruteForceSkipped: true,
        bruteForceTimeMs: null,
      },
    ],
  });
  assert.equal(valid.comparisons.length, 1);
});

test('runOptimize and runBenchmark handle request timeouts and caller AbortController cancellation cleanly', async () => {
  assert.ok(DEFAULT_REQUEST_TIMEOUT_MS >= 1000);
  const originalFetch = globalThis.fetch;

  try {
    // 1. Timeout simulation
    globalThis.fetch = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            const err = new Error('The operation was aborted.');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true }
        );
      });

    await assert.rejects(
      () => runOptimize(5000, [], null, { timeoutMs: 20 }),
      (err) => err.code === 'TIMEOUT_ERROR' && /timed out/i.test(err.message)
    );

    // 2. Caller AbortController cancellation preserves AbortError
    const controller = new AbortController();
    const pendingBench = runBenchmark({}, { signal: controller.signal, timeoutMs: 5000 });
    controller.abort();
    await assert.rejects(() => pendingBench, (err) => err.name === 'AbortError');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
