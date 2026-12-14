'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../app');
const { loadLocalEnv } = require('../server');
const rawBruteForce = require('../../algorithms/bruteForce');
const rawGreedy = require('../../algorithms/greedy');
const rawKnapsack = require('../../algorithms/knapsack');
const {
  runGreedy,
  runKnapsackDP,
  runBruteForce,
  runAllOptimizations,
} = require('../services/algorithmRunner');
const {
  ValidationError,
  DEFAULT_MAX_BUDGET,
  DEFAULT_MAX_DP_CELLS,
  DEFAULT_MAX_BRUTE_FORCE_RESOURCES,
} = require('../services/validation');
const {
  BENCHMARK_LIMITS,
  generateResourceDataset,
  benchmarkScenario,
  runBenchmarkSuite,
} = require('../benchmarks/benchmark');

async function startTestServer(options = {}) {
  const app = createApp(options);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function assertConsistentAlgorithmShape(result, expectedAlgorithm, budget) {
  assert.equal(result.algorithm, expectedAlgorithm);
  assert.ok(Array.isArray(result.selectedResources));
  assert.ok(Array.isArray(result.selectedResourceIds));
  assert.equal(result.selectedResources.length, result.selectedResourceIds.length);
  assert.equal(typeof result.totalCost, 'number');
  assert.equal(typeof result.totalCapacity, 'number');
  assert.equal(typeof result.unusedBudget, 'number');
  assert.equal(result.unusedBudget, result.remainingBudget);
  assert.equal(result.totalCost + result.unusedBudget, budget);
  assert.ok(result.totalCost <= budget);
  assert.equal(typeof result.budgetUtilization, 'number');
  assert.equal(typeof result.executionTimeMs, 'number');
  assert.ok(result.executionTimeMs >= 0);

  for (const item of result.selectedResources) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.name, 'string');
    assert.equal(typeof item.provider, 'string');
    assert.equal(typeof item.category, 'string');
    assert.equal(typeof item.monthlyCost, 'number');
    assert.equal(typeof item.capacity, 'number');
    assert.equal(typeof item.efficiencyRatio, 'number');
  }
}

test('1. GET /api/health returns CloudWise service status and model metadata', async () => {
  const srv = await startTestServer();
  try {
    const res = await fetch(`${srv.baseUrl}/api/health`);
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'CloudWise Backend API');
    assert.equal(data.model, '0/1-knapsack-independent-resources');
    assert.equal(data.currency, 'INR');
    assert.equal(data.capacityUnit, 'Capacity Units');
    assert.deepEqual(data.algorithms, ['brute-force', 'greedy', 'dp']);
    assert.equal(data.bruteForceMaxResources, DEFAULT_MAX_BRUTE_FORCE_RESOURCES);
    assert.equal(data.dpMaxBudget, DEFAULT_MAX_BUDGET);
    assert.equal(data.dpMaxCells, DEFAULT_MAX_DP_CELLS);
    assert.equal(typeof data.timestamp, 'string');
    assert.equal(typeof data.uptimeSeconds, 'number');
  } finally {
    await srv.close();
  }
});

test('2. POST /api/optimize solves CloudWise Small+Large example across all three algorithms', async () => {
  const srv = await startTestServer();
  try {
    const payload = {
      budget: 25000,
      currentDeploymentCost: 30000,
      resources: [
        { id: 'ec2-small', name: 'EC2 Small', provider: 'AWS', category: 'compute', monthlyCost: 5000, capacity: 10 },
        { id: 'ec2-medium', name: 'EC2 Medium', provider: 'AWS', category: 'compute', monthlyCost: 10000, capacity: 30 },
        { id: 'ec2-large', name: 'EC2 Large', provider: 'AWS', category: 'compute', monthlyCost: 20000, capacity: 40 },
      ],
    };

    const res = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.budget, 25000);
    assert.equal(data.currency, 'INR');
    assert.equal(data.capacityUnit, 'Capacity Units');
    assert.equal(data.resourceCount, 3);
    assert.equal(data.currentDeploymentCost, 30000);
    assert.equal(data.bruteForceAvailable, true);
    assert.equal(data.bruteForceMessage, null);

    assertConsistentAlgorithmShape(data.greedy, 'greedy', 25000);
    assertConsistentAlgorithmShape(data.dp, 'dp', 25000);
    assertConsistentAlgorithmShape(data.bruteForce, 'brute-force', 25000);

    assert.deepEqual(data.greedy.selectedResourceIds, ['ec2-medium', 'ec2-small']);
    assert.equal(data.greedy.totalCost, 15000);
    assert.equal(data.greedy.totalCapacity, 40);
    assert.equal(data.greedy.unusedBudget, 10000);
    assert.equal(data.greedy.budgetUtilization, 60);
    assert.equal(data.greedy.estimatedSavings, 15000);

    assert.deepEqual(data.dp.selectedResourceIds, ['ec2-small', 'ec2-large']);
    assert.equal(data.dp.totalCost, 25000);
    assert.equal(data.dp.totalCapacity, 50);
    assert.equal(data.dp.unusedBudget, 0);
    assert.equal(data.dp.budgetUtilization, 100);
    assert.equal(data.dp.estimatedSavings, 5000);

    assert.deepEqual(data.bruteForce.selectedResourceIds, ['ec2-small', 'ec2-large']);
    assert.equal(data.bruteForce.totalCapacity, 50);

    assert.equal(data.comparison.capacityDifference, 10);
    assert.equal(data.comparison.percentageImprovement, 25);
    assert.equal(data.comparison.greedyShortfallPercentage, 20);
    assert.equal(data.comparison.bruteForceCapacityDifference, 0);
    assert.equal(data.comparison.estimatedSavings.dp, 5000);
    assert.equal(data.comparison.estimatedSavings.greedy, 15000);
  } finally {
    await srv.close();
  }
});

test('3. Estimated savings handles omitted baseline (null) and negative savings (cost increase)', async () => {
  const srv = await startTestServer();
  try {
    const baseResource = [{ id: 'R1', monthlyCost: 8000, capacity: 25 }];

    const noBaselineRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 10000, resources: baseResource }),
    });
    const noBaseline = await noBaselineRes.json();
    assert.equal(noBaselineRes.status, 200);
    assert.equal(noBaseline.currentDeploymentCost, null);
    assert.equal(noBaseline.dp.unusedBudget, 2000);
    assert.equal(noBaseline.dp.estimatedSavings, null);
    assert.equal(noBaseline.comparison.estimatedSavings.dp, null);

    const increaseRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        budget: 10000,
        currentDeploymentCost: 5000,
        resources: baseResource,
      }),
    });
    const increaseData = await increaseRes.json();
    assert.equal(increaseRes.status, 200);
    assert.equal(increaseData.dp.totalCost, 8000);
    assert.equal(increaseData.dp.estimatedSavings, -3000);
    assert.equal(increaseData.comparison.estimatedSavings.dp, -3000);
  } finally {
    await srv.close();
  }
});

test('4. POST /api/optimize rejects invalid request bodies, malformed JSON, and missing fields', async () => {
  const srv = await startTestServer();
  try {
    for (const body of [{}, { budget: 100 }, { resources: [] }, []]) {
      const res = await fetch(`${srv.baseUrl}/api/optimize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      assert.equal(res.status, 400);
      assert.equal(data.error.code, 'VALIDATION_ERROR');
    }

    for (const rawBody of ['{bad json', 'null', JSON.stringify('invalid')]) {
      const malformed = await fetch(`${srv.baseUrl}/api/optimize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
      });
      const malformedData = await malformed.json();
      assert.equal(malformed.status, 400);
      assert.equal(malformedData.error.code, 'INVALID_JSON');
    }
  } finally {
    await srv.close();
  }
});

test('5. POST /api/optimize handles empty resources, zero budget, and zero-capacity percentage comparisons safely', async () => {
  const srv = await startTestServer();
  try {
    const emptyRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 5000, resources: [] }),
    });
    const emptyData = await emptyRes.json();
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyData.greedy.totalCapacity, 0);
    assert.equal(emptyData.dp.totalCapacity, 0);
    assert.equal(emptyData.bruteForce.totalCapacity, 0);
    assert.equal(emptyData.dp.unusedBudget, 5000);
    assert.equal(emptyData.comparison.percentageImprovement, null);
    assert.equal(emptyData.comparison.greedyShortfallPercentage, null);

    const zeroBudgetRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        budget: 0,
        resources: [{ id: 'R1', monthlyCost: 500, capacity: 10 }],
      }),
    });
    const zeroData = await zeroBudgetRes.json();
    assert.equal(zeroBudgetRes.status, 200);
    assert.deepEqual(zeroData.greedy.selectedResourceIds, []);
    assert.deepEqual(zeroData.dp.selectedResourceIds, []);
    assert.deepEqual(zeroData.bruteForce.selectedResourceIds, []);
    assert.equal(zeroData.dp.totalCapacity, 0);
    assert.equal(zeroData.dp.budgetUtilization, 0);
    assert.equal(zeroData.comparison.percentageImprovement, null);
    assert.equal(zeroData.comparison.greedyShortfallPercentage, null);

    const zeroCapRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        budget: 1000,
        resources: [
          { id: 'Z1', monthlyCost: 400, capacity: 0 },
          { id: 'Z2', monthlyCost: 600, capacity: 0 },
        ],
      }),
    });
    const zeroCap = await zeroCapRes.json();
    assert.equal(zeroCapRes.status, 200);
    assert.equal(zeroCap.dp.totalCapacity, 0);
    assert.equal(zeroCap.greedy.totalCapacity, 0);
    assert.equal(zeroCap.comparison.percentageImprovement, null);
    assert.equal(zeroCap.comparison.greedyShortfallPercentage, null);
  } finally {
    await srv.close();
  }
});

test('6. Validation rejects duplicate IDs, bad metadata strings, unsafe integers, and cumulative overflow', async () => {
  const srv = await startTestServer();
  try {
    const invalidPayloads = [
      { budget: null, resources: [] },
      { budget: [], resources: [] },
      { budget: '100', resources: [] },
      { budget: -1, resources: [] },
      { budget: 5.5, resources: [] },
      { budget: Number.MAX_SAFE_INTEGER + 1, resources: [] },
      { budget: 100, resources: null },
      { budget: 100, resources: 'bad' },
      { budget: 100, currentDeploymentCost: -1, resources: [] },
      { budget: 100, currentDeploymentCost: 10.5, resources: [] },
      { budget: 100, currentDeploymentCost: '500', resources: [] },
      { budget: 100, currentDeploymentCost: Number.MAX_SAFE_INTEGER + 1, resources: [] },
      { budget: 100, resources: [null] },
      { budget: 100, resources: [[]] },
      { budget: 100, resources: [{ monthlyCost: 10, capacity: 5 }] },
      { budget: 100, resources: [{ id: '   ', monthlyCost: 10, capacity: 5 }] },
      { budget: 100, resources: [{ id: 123, monthlyCost: 10, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', name: '   ', monthlyCost: 10, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', provider: '   ', monthlyCost: 10, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', category: null, monthlyCost: 10, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: 0, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: -5, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: 2.5, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: '50', capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: Number.MAX_SAFE_INTEGER + 1, capacity: 5 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: 10, capacity: -1 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: 10, capacity: 1.5 }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: 10, capacity: '5' }] },
      { budget: 100, resources: [{ id: 'R1', monthlyCost: 10, capacity: Number.MAX_SAFE_INTEGER + 1 }] },
      {
        budget: 100,
        resources: [
          { id: 'DUP', monthlyCost: 20, capacity: 4 },
          { id: ' DUP ', monthlyCost: 30, capacity: 6 },
        ],
      },
      {
        budget: 100,
        resources: [
          { id: 'CAP1', monthlyCost: 10, capacity: Number.MAX_SAFE_INTEGER },
          { id: 'CAP2', monthlyCost: 10, capacity: 1 },
        ],
      },
      {
        budget: 100,
        resources: [
          { id: 'COST1', monthlyCost: Number.MAX_SAFE_INTEGER, capacity: 1 },
          { id: 'COST2', monthlyCost: 1, capacity: 1 },
        ],
      },
    ];

    for (const payload of invalidPayloads) {
      const res = await fetch(`${srv.baseUrl}/api/optimize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
      assert.equal(data.error.code, 'VALIDATION_ERROR');
    }
  } finally {
    await srv.close();
  }
});

test('7. Greedy uses exact BigInt ratio comparison and deterministic tie breaking', () => {
  const r1 = { id: 'R1', monthlyCost: 100000001, capacity: 100000002 }; // ratio 1 + 1/100000001
  const r2 = { id: 'R2', monthlyCost: 100000000, capacity: 100000001 }; // strictly higher ratio 1 + 1/100000000

  // Verify float product loses 1 unit while BigInt resolves strictly
  assert.equal((r2.capacity * r1.monthlyCost) - (r1.capacity * r2.monthlyCost), 0);
  assert.equal((BigInt(r2.capacity) * BigInt(r1.monthlyCost)) - (BigInt(r1.capacity) * BigInt(r2.monthlyCost)), 1n);

  const greedyOut = runGreedy(100000001, [r1, r2]);
  assert.deepEqual(greedyOut.selectedResourceIds, ['R2']);
  assert.equal(greedyOut.totalCost, 100000000);
  assert.equal(greedyOut.totalCapacity, 100000001);

  // Equal ratio tie (exact 0.25 CU/INR for both): preserves deterministic input order
  const tiedInputs = [
    { id: 'TIE-1', monthlyCost: 400, capacity: 100 },
    { id: 'TIE-2', monthlyCost: 400, capacity: 100 },
  ];
  const tieSnapshot = JSON.stringify(tiedInputs);
  const tiedFirst = runGreedy(400, tiedInputs);
  const tiedReversed = runGreedy(400, [tiedInputs[1], tiedInputs[0]]);
  assert.deepEqual(tiedFirst.selectedResourceIds, ['TIE-1']);
  assert.deepEqual(tiedReversed.selectedResourceIds, ['TIE-2']);
  assert.equal(JSON.stringify(tiedInputs), tieSnapshot);
});

test('8. Brute Force and DP exact resource limits (+1 boundary) and O(2^n) API skip behavior', async () => {
  const resources21 = Array.from(
    { length: DEFAULT_MAX_BRUTE_FORCE_RESOURCES + 1 },
    (_, i) => ({
      id: `RES-${i + 1}`,
      monthlyCost: 2,
      capacity: 5,
    })
  );

  // Exact Brute Force cap n=20 runs directly; n=21 throws ValidationError
  const resources20 = resources21.slice(0, DEFAULT_MAX_BRUTE_FORCE_RESOURCES);
  const directBf20 = runBruteForce(10, resources20);
  assert.equal(directBf20.totalCapacity, 25);
  assert.throws(() => runBruteForce(20, resources21), ValidationError);

  const srv = await startTestServer();
  try {
    // Exact Brute Force cap n=20 runs Brute Force via API
    const res20 = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 10, resources: resources20 }),
    });
    const data20 = await res20.json();
    assert.equal(res20.status, 200);
    assert.equal(data20.bruteForceAvailable, true);
    assert.equal(data20.bruteForce.totalCapacity, 25);
    assert.equal(data20.dp.totalCapacity, 25);

    // n=21 safely skips Brute Force while running Greedy and DP
    const res21 = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 20, resources: resources21 }),
    });
    const data21 = await res21.json();
    assert.equal(res21.status, 200);
    assert.equal(data21.bruteForceAvailable, false);
    assert.equal(data21.bruteForce, null);
    assert.match(data21.bruteForceMessage, /O\(2\^n\)/);
    assert.equal(data21.dp.totalCapacity, 50);

    // Exact DEFAULT_MAX_BUDGET (1,000,000) vs +1
    const maxBudgetRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: DEFAULT_MAX_BUDGET, resources: [] }),
    });
    assert.equal(maxBudgetRes.status, 200);

    const overBudgetRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: DEFAULT_MAX_BUDGET + 1, resources: [] }),
    });
    assert.equal(overBudgetRes.status, 400);

    // Exact DEFAULT_MAX_DP_CELLS: (5 + 1) * (999,999 + 1) = 6,000,000 vs +1 budget unit (6,000,006)
    const fiveNodes = Array.from({ length: 5 }, (_, i) => ({
      id: `DP-${i + 1}`,
      monthlyCost: 200_000,
      capacity: 10 + i,
    }));
    const exactCellsRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 999_999, resources: fiveNodes }),
    });
    const exactCells = await exactCellsRes.json();
    assert.equal(exactCellsRes.status, 200);
    assert.equal(exactCells.dp.totalCapacity, 50);

    const overCellsRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 1_000_000, resources: fiveNodes }),
    });
    assert.equal(overCellsRes.status, 400);
  } finally {
    await srv.close();
  }
});

test('9. Error handling covers 404 routes, 413 oversized payload, and FRONTEND_ORIGIN CORS', async () => {
  const srv = await startTestServer({ frontendOrigin: 'https://cloudwise.vercel.app' });
  try {
    const notFoundRes = await fetch(`${srv.baseUrl}/api/unknown`);
    const notFoundData = await notFoundRes.json();
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundData.error.code, 'NOT_FOUND');

    const oversizedBody = JSON.stringify({
      budget: 1000,
      resources: [{ id: 'R1', name: 'x'.repeat(1_200_000), monthlyCost: 100, capacity: 10 }],
    });
    const bigRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversizedBody,
    });
    const bigData = await bigRes.json();
    assert.equal(bigRes.status, 413);
    assert.equal(bigData.error.code, 'PAYLOAD_TOO_LARGE');

    const allowedCors = await fetch(`${srv.baseUrl}/api/health`, {
      headers: { Origin: 'https://cloudwise.vercel.app' },
    });
    assert.equal(
      allowedCors.headers.get('access-control-allow-origin'),
      'https://cloudwise.vercel.app'
    );

    const blockedCors = await fetch(`${srv.baseUrl}/api/health`, {
      headers: { Origin: 'https://blocked.example.com' },
    });
    assert.equal(blockedCors.headers.get('access-control-allow-origin'), null);
  } finally {
    await srv.close();
  }
});

test('10. Exhaustive 57-case verification: DP and Brute Force agree on optimal capacity', () => {
  const exactExhaustive = (budget, resources) => {
    let bestCap = 0;
    for (let mask = 0; mask < 1 << resources.length; mask += 1) {
      let cost = 0;
      let cap = 0;
      for (let i = 0; i < resources.length; i += 1) {
        if (mask & (1 << i)) {
          cost += resources[i].monthlyCost;
          cap += resources[i].capacity;
        }
      }
      if (cost <= budget && cap > bestCap) bestCap = cap;
    }
    return bestCap;
  };

  const cases = [
    { name: 'Empty', budget: 100, resources: [] },
    { name: 'Zero budget', budget: 0, resources: [{ id: 'R1', monthlyCost: 10, capacity: 5 }] },
    { name: 'Exact match', budget: 50, resources: [{ id: 'R1', monthlyCost: 50, capacity: 12 }] },
    { name: 'Insufficient budget', budget: 40, resources: [{ id: 'R1', monthlyCost: 50, capacity: 12 }] },
    {
      name: 'CloudWise Small+Large',
      budget: 25000,
      resources: [
        { id: 'ec2-small', monthlyCost: 5000, capacity: 10 },
        { id: 'ec2-medium', monthlyCost: 10000, capacity: 30 },
        { id: 'ec2-large', monthlyCost: 20000, capacity: 40 },
      ],
    },
    {
      name: 'Equal capacity tie',
      budget: 6,
      resources: [
        { id: 'R1', monthlyCost: 3, capacity: 10 },
        { id: 'R2', monthlyCost: 4, capacity: 10 },
        { id: 'R3', monthlyCost: 3, capacity: 10 },
      ],
    },
    {
      name: 'Zero capacity items',
      budget: 10,
      resources: [
        { id: 'Z1', monthlyCost: 4, capacity: 0 },
        { id: 'Z2', monthlyCost: 6, capacity: 0 },
      ],
    },
  ];

  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let t = 0; t < 50; t += 1) {
    const n = 1 + Math.floor(nextRand() * 12);
    const resources = [];
    let sumCost = 0;
    for (let i = 0; i < n; i += 1) {
      const monthlyCost = 1 + Math.floor(nextRand() * 25);
      const capacity = Math.floor(nextRand() * 60);
      sumCost += monthlyCost;
      resources.push({ id: `R${i}`, name: `Node ${i}`, monthlyCost, capacity });
    }
    cases.push({
      name: `Random#${t}`,
      budget: Math.floor(nextRand() * (sumCost + 5)),
      resources,
    });
  }

  assert.equal(cases.length, 57);
  for (const tc of cases) {
    const snapshot = JSON.stringify(tc.resources);
    const out = runAllOptimizations(tc.budget, tc.resources);
    const optimalCap = exactExhaustive(tc.budget, tc.resources);

    assert.equal(out.dp.totalCapacity, optimalCap, `${tc.name} DP`);
    assert.equal(out.bruteForce.totalCapacity, optimalCap, `${tc.name} BF`);
    assert.equal(JSON.stringify(tc.resources), snapshot);
    assert.equal(out.comparison.capacityDifference, out.dp.totalCapacity - out.greedy.totalCapacity);

    for (const algo of [out.greedy, out.dp, out.bruteForce]) {
      assertConsistentAlgorithmShape(algo, algo.algorithm, tc.budget);
      const sumCost = algo.selectedResources.reduce((s, r) => s + r.monthlyCost, 0);
      const sumCap = algo.selectedResources.reduce((s, r) => s + r.capacity, 0);
      assert.equal(sumCost, algo.totalCost);
      assert.equal(sumCap, algo.totalCapacity);
      assert.equal(new Set(algo.selectedResourceIds).size, algo.selectedResources.length);
    }
  }
});

test('11. POST /api/benchmark runs reproducible CloudWise suites and rejects invalid workloads', async () => {
  const ds1 = generateResourceDataset({ count: 10, seed: 20261211 });
  const ds2 = generateResourceDataset({ count: 10, seed: 20261211 });
  assert.deepEqual(ds1, ds2);

  const srv = await startTestServer();
  try {
    // Empty body runs default CloudWise benchmark config cleanly
    const defaultRes = await fetch(`${srv.baseUrl}/api/benchmark`, { method: 'POST' });
    const defaultData = await defaultRes.json();
    assert.equal(defaultRes.status, 200);
    assert.equal(defaultData.metadata.seed, 20261211);
    assert.equal(defaultData.metadata.currency, 'INR');
    assert.equal(defaultData.comparisons.length, 9);

    const exampleRow = defaultData.comparisons.find((c) => c.scenarioId === 'cloudwise-example');
    assert.equal(exampleRow.greedyCapacity, 40);
    assert.equal(exampleRow.dpCapacity, 50);
    assert.equal(exampleRow.bruteForceCapacity, 50);
    assert.equal(exampleRow.capacityGap, 10);
    assert.equal(exampleRow.percentageImprovement, 25);
    assert.equal(exampleRow.greedyShortfallPercentage, 20);

    // Identical explicit configs reproduce deterministic outputs and respect BF cap 15 vs 16
    const body = JSON.stringify({
      seed: 987654,
      warmupRuns: 1,
      repetitions: 2,
      resourceCounts: [15, 16],
      scalingBudget: 1500,
      budgetScalingResourceCount: 10,
      budgetScalingBudgets: [1000],
    });
    const [r1, r2] = await Promise.all([
      fetch(`${srv.baseUrl}/api/benchmark`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
      fetch(`${srv.baseUrl}/api/benchmark`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
    ]);
    const [d1, d2] = await Promise.all([r1.json(), r2.json()]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);

    const stripTiming = (rows) =>
      rows.map(({ greedyTimeMs, dpTimeMs, bruteForceTimeMs, ...rest }) => rest);
    assert.deepEqual(stripTiming(d1.comparisons), stripTiming(d2.comparisons));

    const atCap = d1.comparisons.find((c) => c.scenarioId === 'resource-scaling-15');
    const overCap = d1.comparisons.find((c) => c.scenarioId === 'resource-scaling-16');
    assert.equal(atCap.bruteForceSkipped, false);
    assert.equal(atCap.bruteForceCapacity, atCap.dpCapacity);
    assert.equal(overCap.bruteForceSkipped, true);
    assert.equal(overCap.bruteForceCapacity, null);

    // Non-JSON Content-Type rejected with 415
    const nonJsonRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not json',
    });
    assert.equal(nonJsonRes.status, 415);

    // Excessive aggregate workload rejected immediately before execution
    const startNs = process.hrtime.bigint();
    const heavyRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        warmupRuns: 10,
        repetitions: 30,
        resourceCounts: [100, 100, 100, 100],
        scalingBudget: 20_000,
        budgetScalingResourceCount: 100,
        budgetScalingBudgets: [20_000, 20_000, 20_000, 20_000],
      }),
    });
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const heavyData = await heavyRes.json();
    assert.equal(heavyRes.status, 400);
    assert.equal(heavyData.error.code, 'VALIDATION_ERROR');
    assert.match(heavyData.error.message, /Total benchmark workload/i);
    assert.ok(elapsedMs < 200);
  } finally {
    await srv.close();
  }
});

test('12. Benchmark scenario preserves unmutated input datasets across all algorithms', () => {
  const resources = generateResourceDataset({ count: 10, seed: 12345 });
  const snapshot = JSON.stringify(resources);
  const outcome = benchmarkScenario({
    scenarioId: 'snapshot-check',
    category: 'unit',
    label: 'Unmutated dataset check',
    budget: 3000,
    resources,
    warmupRuns: 1,
    repetitions: 2,
  });
  assert.equal(JSON.stringify(resources), snapshot);
  assert.equal(outcome.comparison.dpCapacity, outcome.comparison.bruteForceCapacity);
  assert.equal(outcome.records.every((r) => r.resourceCount === 10 && r.budget === 3000), true);
  assert.ok(runBenchmarkSuite({ warmupRuns: 0, repetitions: 1, resourceCounts: [5], budgetScalingBudgets: [500] }).comparisons.length === 3);
});

test('13. loadLocalEnv loads missing keys from .env without overriding existing env vars', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudwise-env-'));
  const envFile = path.join(tmpDir, '.env');
  fs.writeFileSync(envFile, 'CW_TEST_NEW=from_file\nCW_TEST_EXISTING=from_file\n', 'utf8');

  const prevExisting = process.env.CW_TEST_EXISTING;
  const prevNew = process.env.CW_TEST_NEW;
  process.env.CW_TEST_EXISTING = 'from_host';
  delete process.env.CW_TEST_NEW;

  try {
    loadLocalEnv(envFile);
    assert.equal(process.env.CW_TEST_NEW, 'from_file');
    assert.equal(process.env.CW_TEST_EXISTING, 'from_host');
  } finally {
    if (prevExisting === undefined) delete process.env.CW_TEST_EXISTING;
    else process.env.CW_TEST_EXISTING = prevExisting;
    if (prevNew === undefined) delete process.env.CW_TEST_NEW;
    else process.env.CW_TEST_NEW = prevNew;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('14. Direct runner/algorithm boundaries, maxCells, swapped args, 415 optimize, and benchmark repetition cap', async () => {
  // Direct runKnapsackDP() budget, default DEFAULT_MAX_DP_CELLS (6,000,000), and custom maxCells limits
  assert.equal(runKnapsackDP(DEFAULT_MAX_BUDGET, []).totalCapacity, 0);
  assert.throws(() => runKnapsackDP(DEFAULT_MAX_BUDGET + 1, []), ValidationError);
  assert.throws(
    () => runKnapsackDP(2_000_000, [{ id: 'R1', monthlyCost: 5, capacity: 10 }]),
    ValidationError
  );

  const fiveNodes = Array.from({ length: 5 }, (_, i) => ({
    id: `DP-${i + 1}`,
    monthlyCost: 200_000,
    capacity: 10 + i,
  }));
  assert.equal(runKnapsackDP(999_999, fiveNodes).totalCapacity, 50);
  assert.throws(() => runKnapsackDP(1_000_000, fiveNodes), ValidationError);

  // Exact custom cell boundary: (2 + 1) * (9 + 1) = 30 passes; budget 10 -> 33 > 30 throws
  const twoNodes = [
    { id: 'R1', monthlyCost: 1, capacity: 2 },
    { id: 'R2', monthlyCost: 1, capacity: 3 },
  ];
  assert.equal(runKnapsackDP(9, twoNodes, { maxCells: 30 }).totalCapacity, 5);
  assert.throws(() => runKnapsackDP(10, twoNodes, { maxCells: 30 }), ValidationError);

  // Direct runner & raw algorithm invalid / swapped argument handling and input immutability
  const immutableSnap = JSON.stringify(twoNodes);
  assert.throws(() => runAllOptimizations(twoNodes, 10), ValidationError);
  assert.throws(() => runGreedy(twoNodes, 10), ValidationError);
  assert.throws(() => runKnapsackDP(twoNodes, 10), ValidationError);
  assert.throws(() => runBruteForce(twoNodes, 10), ValidationError);
  assert.throws(() => runAllOptimizations(10, 'not-an-array'), ValidationError);
  assert.throws(() => runAllOptimizations(-1, twoNodes), ValidationError);
  assert.throws(() => runAllOptimizations(10.5, twoNodes), ValidationError);
  assert.throws(() => runAllOptimizations(Number.MAX_SAFE_INTEGER + 1, twoNodes), ValidationError);
  assert.throws(() => rawGreedy(10, twoNodes), /Resources must be an array/);
  assert.throws(() => rawKnapsack(10, twoNodes), /Resources must be an array/);
  assert.throws(() => rawBruteForce(10, twoNodes), /Resources must be an array/);
  assert.equal(rawGreedy(twoNodes, 2).totalCapacity, 5);
  assert.equal(rawKnapsack(twoNodes, 2).totalCapacity, 5);
  assert.equal(rawBruteForce(twoNodes, 2).totalCapacity, 5);
  assert.equal(JSON.stringify(twoNodes), immutableSnap);

  const srv = await startTestServer();
  try {
    // POST /api/optimize rejects non-JSON Content-Type with 415 UNSUPPORTED_MEDIA_TYPE
    const optNonJson = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not json',
    });
    const optNonJsonData = await optNonJson.json();
    assert.equal(optNonJson.status, 415);
    assert.equal(optNonJsonData.error.code, 'UNSUPPORTED_MEDIA_TYPE');

    // POST /api/benchmark allows exact BENCHMARK_LIMITS.maxRepetitions (50) and rejects maxRepetitions + 1 (51)
    const maxRepRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        warmupRuns: 0,
        repetitions: BENCHMARK_LIMITS.maxRepetitions,
        resourceCounts: [1],
        scalingBudget: 10,
        budgetScalingResourceCount: 1,
        budgetScalingBudgets: [10],
      }),
    });
    assert.equal(maxRepRes.status, 200);

    const overRepRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repetitions: BENCHMARK_LIMITS.maxRepetitions + 1 }),
    });
    const overRepData = await overRepRes.json();
    assert.equal(overRepRes.status, 400);
    assert.equal(overRepData.error.code, 'VALIDATION_ERROR');
  } finally {
    await srv.close();
  }
});
