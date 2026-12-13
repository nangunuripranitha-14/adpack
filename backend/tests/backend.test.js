'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../app');
const { loadLocalEnv } = require('../server');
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
  DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS,
} = require('../services/validation');
const {
  BENCHMARK_LIMITS,
  generateCampaignDataset,
  benchmarkScenario,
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
  assert.ok(Array.isArray(result.selectedCampaigns));
  assert.ok(Array.isArray(result.selectedCampaignIds));
  assert.equal(result.selectedCampaigns.length, result.selectedCampaignIds.length);
  assert.equal(typeof result.totalCost, 'number');
  assert.equal(typeof result.totalRevenue, 'number');
  assert.equal(typeof result.unusedBudget, 'number');
  assert.equal(result.unusedBudget, result.remainingBudget);
  assert.equal(result.totalCost + result.unusedBudget, budget);
  assert.ok(result.totalCost <= budget);
  assert.equal(typeof result.budgetUtilization, 'number');
  assert.equal(typeof result.executionTimeMs, 'number');
  assert.ok(result.executionTimeMs >= 0);

  for (const item of result.selectedCampaigns) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.name, 'string');
    assert.equal(typeof item.cost, 'number');
    assert.equal(typeof item.revenue, 'number');
    assert.equal(typeof item.ratio, 'number');
  }
}

test('1. GET /api/health returns server status and algorithm metadata', async () => {
  const srv = await startTestServer();
  try {
    const res = await fetch(`${srv.baseUrl}/api/health`);
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'AdPack Backend API');
    assert.deepEqual(data.algorithms, ['brute-force', 'greedy', 'dp']);
    assert.equal(data.bruteForceMaxCampaigns, DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS);
    assert.equal(typeof data.timestamp, 'string');
    assert.equal(typeof data.uptimeSeconds, 'number');
  } finally {
    await srv.close();
  }
});

test('2. POST /api/optimize solves Assignment Example 2 across all three algorithms', async () => {
  const srv = await startTestServer();
  try {
    const payload = {
      budget: 10,
      campaigns: [
        { id: 'A', name: 'Campaign A', cost: 6, revenue: 10 },
        { id: 'B', name: 'Campaign B', cost: 5, revenue: 6 },
        { id: 'C', name: 'Campaign C', cost: 5, revenue: 6 },
      ],
    };

    const res = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.budget, 10);
    assert.equal(data.campaignCount, 3);
    assert.equal(data.bruteForceAvailable, true);
    assert.equal(data.bruteForceMessage, null);

    assertConsistentAlgorithmShape(data.greedy, 'greedy', 10);
    assertConsistentAlgorithmShape(data.dp, 'dp', 10);
    assertConsistentAlgorithmShape(data.bruteForce, 'brute-force', 10);

    assert.deepEqual(data.greedy.selectedCampaignIds, ['A']);
    assert.equal(data.greedy.totalRevenue, 10);
    assert.equal(data.greedy.unusedBudget, 4);

    assert.deepEqual(data.dp.selectedCampaignIds, ['B', 'C']);
    assert.equal(data.dp.totalRevenue, 12);
    assert.equal(data.dp.unusedBudget, 0);

    assert.deepEqual(data.bruteForce.selectedCampaignIds, ['B', 'C']);
    assert.equal(data.bruteForce.totalRevenue, 12);

    assert.equal(data.comparison.revenueDifference, 2);
    assert.equal(data.comparison.percentageImprovement, 20);
    assert.equal(data.comparison.bruteForceRevenueDifference, 0);
  } finally {
    await srv.close();
  }
});

test('3 & 4. POST /api/optimize rejects invalid request bodies, malformed JSON, and missing fields', async () => {
  const srv = await startTestServer();
  try {
    for (const body of [{}, { budget: 10 }, { campaigns: [] }, []]) {
      const res = await fetch(`${srv.baseUrl}/api/optimize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      assert.equal(res.status, 400);
      assert.equal(data.error.code, 'VALIDATION_ERROR');
    }

    for (const rawBody of ['{bad json', JSON.stringify('invalid')]) {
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

test('5 & 6. POST /api/optimize handles empty campaign list and zero budget cleanly', async () => {
  const srv = await startTestServer();
  try {
    const emptyRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 50, campaigns: [] }),
    });
    const emptyData = await emptyRes.json();
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyData.greedy.totalRevenue, 0);
    assert.equal(emptyData.dp.totalRevenue, 0);
    assert.equal(emptyData.bruteForce.totalRevenue, 0);
    assert.equal(emptyData.dp.unusedBudget, 50);
    assert.equal(emptyData.comparison.percentageImprovement, null);

    const zeroRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        budget: 0,
        campaigns: [{ id: 'C1', cost: 5, revenue: 10 }],
      }),
    });
    const zeroData = await zeroRes.json();
    assert.equal(zeroRes.status, 200);
    assert.deepEqual(zeroData.greedy.selectedCampaignIds, []);
    assert.deepEqual(zeroData.dp.selectedCampaignIds, []);
    assert.deepEqual(zeroData.bruteForce.selectedCampaignIds, []);
    assert.equal(zeroData.dp.totalRevenue, 0);
    assert.equal(zeroData.dp.budgetUtilization, 0);
  } finally {
    await srv.close();
  }
});

test('7 & 8. Validation rejects duplicate IDs and invalid campaign/budget values', async () => {
  const srv = await startTestServer();
  try {
    const invalidPayloads = [
      { budget: -1, campaigns: [] },
      { budget: 5.5, campaigns: [] },
      { budget: Number.MAX_SAFE_INTEGER + 1, campaigns: [] },
      { budget: 10, campaigns: [null] },
      { budget: 10, campaigns: [{ id: '   ', cost: 2, revenue: 3 }] },
      { budget: 10, campaigns: [{ id: 'A', name: '   ', cost: 2, revenue: 3 }] },
      { budget: 10, campaigns: [{ id: 'A', cost: 0, revenue: 3 }] },
      { budget: 10, campaigns: [{ id: 'A', cost: -3, revenue: 3 }] },
      { budget: 10, campaigns: [{ id: 'A', cost: 2.5, revenue: 3 }] },
      { budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: -1 }] },
      { budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: 1.5 }] },
      {
        budget: 10,
        campaigns: [
          { id: 'DUP', cost: 2, revenue: 4 },
          { id: 'DUP', cost: 3, revenue: 6 },
        ],
      },
      {
        budget: 10,
        campaigns: [
          { id: 'MAX1', cost: 1, revenue: Number.MAX_SAFE_INTEGER },
          { id: 'MAX2', cost: 1, revenue: 1 },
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
      assert.equal(res.status, 400);
      assert.equal(data.error.code, 'VALIDATION_ERROR');
    }
  } finally {
    await srv.close();
  }
});

test('9. Algorithm runner produces consistent structures and matches DP with Brute Force', () => {
  const cases = [
    {
      budget: 5,
      campaigns: [
        { id: 'P', cost: 2, revenue: 3 },
        { id: 'Q', cost: 3, revenue: 4 },
        { id: 'R', cost: 4, revenue: 5 },
      ],
      expectedOptimal: 7,
    },
    {
      budget: 8,
      campaigns: [
        { id: 'M', cost: 3, revenue: 5 },
        { id: 'N', cost: 4, revenue: 6 },
        { id: 'O', cost: 5, revenue: 8 },
      ],
      expectedOptimal: 13,
    },
    {
      budget: 4,
      campaigns: [{ id: 'BIG', cost: 10, revenue: 50 }],
      expectedOptimal: 0,
    },
  ];

  for (const c of cases) {
    const snapshot = JSON.stringify(c.campaigns);
    const out = runAllOptimizations(c.budget, c.campaigns);

    assertConsistentAlgorithmShape(out.greedy, 'greedy', c.budget);
    assertConsistentAlgorithmShape(out.dp, 'dp', c.budget);
    assertConsistentAlgorithmShape(out.bruteForce, 'brute-force', c.budget);

    assert.equal(out.dp.totalRevenue, c.expectedOptimal);
    assert.equal(out.bruteForce.totalRevenue, out.dp.totalRevenue);
    assert.equal(out.comparison.bruteForceRevenueDifference, 0);
    assert.equal(JSON.stringify(c.campaigns), snapshot);
  }
});

test('10. Brute Force rejects direct over-limit calls and API safely skips O(2^n) above limit', async () => {
  const campaigns21 = Array.from(
    { length: DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS + 1 },
    (_, i) => ({
      id: `CMP-${i + 1}`,
      name: `Campaign ${i + 1}`,
      cost: 2,
      revenue: 5,
    })
  );

  assert.throws(() => runBruteForce(20, campaigns21), ValidationError);

  const srv = await startTestServer();
  try {
    const res = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 20, campaigns: campaigns21 }),
    });
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.bruteForceAvailable, false);
    assert.equal(data.bruteForce, null);
    assert.match(data.bruteForceMessage, /O\(2\^n\)/);
    assert.equal(data.dp.totalRevenue, 50);
    assert.equal(data.greedy.totalRevenue, 50);
  } finally {
    await srv.close();
  }
});

test('11. Error handling enforces DP resource limits, 404 routes, and FRONTEND_ORIGIN CORS', async () => {
  assert.throws(
    () => runKnapsackDP(2_000_000, [{ id: 'A', cost: 5, revenue: 10 }]),
    ValidationError
  );

  const srv = await startTestServer({ frontendOrigin: 'https://adpack-team.vercel.app' });
  try {
    const limitRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        budget: 2_000_000,
        campaigns: [{ id: 'A', cost: 5, revenue: 10 }],
      }),
    });
    const limitData = await limitRes.json();
    assert.equal(limitRes.status, 400);
    assert.equal(limitData.error.code, 'VALIDATION_ERROR');

    const notFoundRes = await fetch(`${srv.baseUrl}/api/unknown-route`);
    const notFoundData = await notFoundRes.json();
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundData.error.code, 'NOT_FOUND');

    const allowedCors = await fetch(`${srv.baseUrl}/api/health`, {
      headers: { Origin: 'https://adpack-team.vercel.app' },
    });
    assert.equal(
      allowedCors.headers.get('access-control-allow-origin'),
      'https://adpack-team.vercel.app'
    );

    const blockedCors = await fetch(`${srv.baseUrl}/api/health`, {
      headers: { Origin: 'https://blocked.example.com' },
    });
    assert.equal(blockedCors.headers.get('access-control-allow-origin'), null);
  } finally {
    await srv.close();
  }
});

test('12. POST /api/benchmark runs reproducible controlled benchmarks and enforces limits', async () => {
  const dataset1 = generateCampaignDataset({ count: 10, seed: 20261211 });
  const dataset2 = generateCampaignDataset({ count: 10, seed: 20261211 });
  assert.deepEqual(dataset1, dataset2);

  const srv = await startTestServer();
  try {
    const res = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        seed: 20261211,
        warmupRuns: 1,
        repetitions: 3,
        campaignCounts: [10, 20],
        scalingBudget: 500,
        budgetScalingCampaignCount: 20,
        budgetScalingBudgets: [250],
      }),
    });
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.metadata.seed, 20261211);
    assert.equal(data.metadata.bruteForceBenchmarkCap, BENCHMARK_LIMITS.maxBruteForceCampaigns);
    assert.equal(data.comparisons.length, 4);

    // n=10 runs Brute Force; n=20 safely skips Brute Force in benchmarks
    const n10 = data.comparisons.find((c) => c.scenarioId === 'campaign-scaling-10');
    const n20 = data.comparisons.find((c) => c.scenarioId === 'campaign-scaling-20');
    const ex2 = data.comparisons.find((c) => c.scenarioId === 'assignment-example-2');

    assert.equal(n10.bruteForceSkipped, false);
    assert.equal(n10.bruteForceRevenue, n10.dpRevenue);
    assert.equal(n20.bruteForceSkipped, true);
    assert.equal(n20.bruteForceRevenue, null);
    assert.equal(ex2.greedyRevenue, 10);
    assert.equal(ex2.dpRevenue, 12);
    assert.equal(ex2.bruteForceRevenue, 12);

    const badRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repetitions: BENCHMARK_LIMITS.maxRepetitions + 1 }),
    });
    const badData = await badRes.json();
    assert.equal(badRes.status, 400);
    assert.equal(badData.error.code, 'VALIDATION_ERROR');
  } finally {
    await srv.close();
  }
});

test('13. Oversized >1mb JSON payload returns HTTP 413 PAYLOAD_TOO_LARGE', async () => {
  const srv = await startTestServer();
  try {
    const oversizedBody = JSON.stringify({
      budget: 10,
      campaigns: [{ id: 'A', name: 'x'.repeat(1_200_000), cost: 5, revenue: 10 }],
    });

    const res = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversizedBody,
    });
    const data = await res.json();

    assert.equal(res.status, 413);
    assert.equal(data.error.code, 'PAYLOAD_TOO_LARGE');
  } finally {
    await srv.close();
  }
});

test('14. POST /api/benchmark supports empty body defaults and rejects non-JSON Content-Type', async () => {
  const srv = await startTestServer();
  try {
    const emptyRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
    });
    const emptyData = await emptyRes.json();
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyData.metadata.seed, 20261211);
    assert.equal(emptyData.comparisons.length, 9);

    const nonJsonRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not json',
    });
    const nonJsonData = await nonJsonRes.json();
    assert.equal(nonJsonRes.status, 415);
    assert.equal(nonJsonData.error.code, 'UNSUPPORTED_MEDIA_TYPE');
  } finally {
    await srv.close();
  }
});

test('15. POST /api/benchmark rejects excessive total workload before running algorithms', async () => {
  const srv = await startTestServer();
  try {
    const startNs = process.hrtime.bigint();
    const res = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        warmupRuns: 10,
        repetitions: 30,
        campaignCounts: [100, 100, 100, 100],
        scalingBudget: 20_000,
        budgetScalingCampaignCount: 100,
        budgetScalingBudgets: [20_000, 20_000, 20_000, 20_000],
      }),
    });
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const data = await res.json();

    assert.equal(res.status, 400);
    assert.equal(data.error.code, 'VALIDATION_ERROR');
    assert.match(data.error.message, /Total benchmark workload/i);
    assert.ok(elapsedMs < 200, `Expected immediate pre-execution rejection, took ${elapsedMs}ms`);
  } finally {
    await srv.close();
  }
});

test('16. Benchmark scenario timing excludes wrapper overhead and preserves deterministic metrics', () => {
  const campaigns = [
    { id: 'A', name: 'Campaign A', cost: 6, revenue: 10 },
    { id: 'B', name: 'Campaign B', cost: 5, revenue: 6 },
    { id: 'C', name: 'Campaign C', cost: 5, revenue: 6 },
  ];

  const outcome = benchmarkScenario({
    scenarioId: 'algo-only-check',
    category: 'unit',
    label: 'Example 2',
    budget: 10,
    campaigns,
    warmupRuns: 1,
    repetitions: 3,
  });

  assert.equal(outcome.comparison.greedyRevenue, 10);
  assert.equal(outcome.comparison.dpRevenue, 12);
  assert.equal(outcome.comparison.bruteForceRevenue, 12);
  assert.ok(outcome.comparison.greedyTimeMs >= 0);
  assert.ok(outcome.comparison.dpTimeMs >= 0);
  assert.ok(outcome.comparison.bruteForceTimeMs >= 0);
});

test('17. Boundary checks: DP cell/budget limits, Brute Force n=20, zero-revenue, and exhaustive verification', async () => {
  assert.equal(DEFAULT_MAX_DP_CELLS, 6_000_000);
  assert.equal(runKnapsackDP(DEFAULT_MAX_BUDGET, []).totalRevenue, 0);
  assert.throws(() => runKnapsackDP(DEFAULT_MAX_BUDGET + 1, []), ValidationError);

  // Exact cell boundary: (2 + 1) * (9 + 1) = 30
  assert.equal(
    runKnapsackDP(9, [{ id: 'A', cost: 1, revenue: 2 }, { id: 'B', cost: 1, revenue: 3 }], { maxCells: 30 }).totalRevenue,
    5
  );
  assert.throws(
    () => runKnapsackDP(10, [{ id: 'A', cost: 1, revenue: 2 }, { id: 'B', cost: 1, revenue: 3 }], { maxCells: 30 }),
    ValidationError
  );

  // Exact Brute Force n=20 boundary in API
  const campaigns20 = Array.from({ length: DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS }, (_, i) => ({
    id: `C${i + 1}`,
    cost: 2,
    revenue: 3,
  }));
  const srv = await startTestServer();
  try {
    const res20 = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 10, campaigns: campaigns20 }),
    });
    const data20 = await res20.json();
    assert.equal(res20.status, 200);
    assert.equal(data20.bruteForceAvailable, true);
    assert.equal(data20.bruteForce.totalRevenue, 15);
    assert.equal(data20.dp.totalRevenue, 15);
  } finally {
    await srv.close();
  }

  // Independent exhaustive 2^n verification across small deterministic edge cases
  const exhaustiveOptimal = (budget, items) => {
    let best = 0;
    for (let mask = 0; mask < 1 << items.length; mask++) {
      let c = 0;
      let r = 0;
      for (let i = 0; i < items.length; i++) {
        if (mask & (1 << i)) {
          c += items[i].cost;
          r += items[i].revenue;
        }
      }
      if (c <= budget && r > best) best = r;
    }
    return best;
  };

  const deterministicCases = [
    { budget: 5, campaigns: [{ id: 'Z', cost: 2, revenue: 0 }, { id: 'P', cost: 3, revenue: 4 }] },
    { budget: 7, campaigns: [{ id: 'A', cost: 3, revenue: 5 }, { id: 'B', cost: 4, revenue: 6 }] },
    { budget: 10, campaigns: [{ id: 'A', cost: 6, revenue: 10 }, { id: 'B', cost: 5, revenue: 6 }, { id: 'C', cost: 5, revenue: 6 }] },
    { budget: 3, campaigns: [{ id: 'BIG', cost: 5, revenue: 20 }] },
  ];

  for (const tc of deterministicCases) {
    const out = runAllOptimizations(tc.budget, tc.campaigns);
    const expected = exhaustiveOptimal(tc.budget, tc.campaigns);
    assert.equal(out.dp.totalRevenue, expected);
    assert.equal(out.bruteForce.totalRevenue, expected);
    assert.ok(out.greedy.totalCost <= tc.budget);
  }
});

test('18. loadLocalEnv loads missing keys from .env without overriding existing env vars', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adpack-env-'));
  const envFile = path.join(tmpDir, '.env');
  fs.writeFileSync(envFile, 'ADPACK_TEST_NEW=from_file\nADPACK_TEST_EXISTING=from_file\n', 'utf8');

  const prevExisting = process.env.ADPACK_TEST_EXISTING;
  const prevNew = process.env.ADPACK_TEST_NEW;
  process.env.ADPACK_TEST_EXISTING = 'from_host';
  delete process.env.ADPACK_TEST_NEW;

  try {
    loadLocalEnv(envFile);
    assert.equal(process.env.ADPACK_TEST_NEW, 'from_file');
    assert.equal(process.env.ADPACK_TEST_EXISTING, 'from_host');
  } finally {
    if (prevExisting === undefined) delete process.env.ADPACK_TEST_EXISTING;
    else process.env.ADPACK_TEST_EXISTING = prevExisting;
    if (prevNew === undefined) delete process.env.ADPACK_TEST_NEW;
    else process.env.ADPACK_TEST_NEW = prevNew;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('19. Zero-greedy percentageImprovement=null and 57-case exhaustive optimality cross-check', () => {
  const zeroGreedyCases = [
    { name: 'empty', budget: 100, campaigns: [] },
    { name: 'zero-budget', budget: 0, campaigns: [{ id: 'X', cost: 1, revenue: 10 }] },
    { name: 'none-fit', budget: 4, campaigns: [{ id: 'X', cost: 5, revenue: 10 }, { id: 'Y', cost: 6, revenue: 20 }] },
    { name: 'zero-revenue', budget: 5, campaigns: [{ id: 'Z1', cost: 2, revenue: 0 }, { id: 'Z2', cost: 3, revenue: 0 }] },
  ];

  for (const tc of zeroGreedyCases) {
    const out = runAllOptimizations(tc.budget, tc.campaigns);
    assert.equal(out.greedy.totalRevenue, 0, `${tc.name} greedy revenue`);
    assert.equal(out.dp.totalRevenue, 0, `${tc.name} dp revenue`);
    assert.equal(out.comparison.revenueDifference, 0, `${tc.name} revenue difference`);
    assert.equal(out.comparison.percentageImprovement, null, `${tc.name} percentageImprovement`);
  }

  const exactExhaustive = (budget, campaigns) => {
    let bestRev = -1;
    const n = campaigns.length;
    for (let mask = 0; mask < 1 << n; mask += 1) {
      let cost = 0;
      let rev = 0;
      for (let i = 0; i < n; i += 1) {
        if (mask & (1 << i)) {
          cost += campaigns[i].cost;
          rev += campaigns[i].revenue;
        }
      }
      if (cost <= budget && rev > bestRev) bestRev = rev;
    }
    return bestRev;
  };

  const cases = [
    { name: 'Example 1', budget: 5, campaigns: [{ id: 'P', cost: 2, revenue: 3 }, { id: 'Q', cost: 3, revenue: 4 }, { id: 'R', cost: 4, revenue: 5 }] },
    { name: 'Example 2', budget: 10, campaigns: [{ id: 'A', cost: 6, revenue: 10 }, { id: 'B', cost: 5, revenue: 6 }, { id: 'C', cost: 5, revenue: 6 }] },
    { name: 'Exercise', budget: 8, campaigns: [{ id: 'M', cost: 3, revenue: 5 }, { id: 'N', cost: 4, revenue: 6 }, { id: 'O', cost: 5, revenue: 8 }] },
    ...zeroGreedyCases,
  ];

  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let t = 0; t < 50; t += 1) {
    const n = 1 + Math.floor(nextRand() * 12);
    const campaigns = [];
    let sumCost = 0;
    for (let i = 0; i < n; i += 1) {
      const cost = 1 + Math.floor(nextRand() * 25);
      const revenue = Math.floor(nextRand() * 60);
      sumCost += cost;
      campaigns.push({ id: `C${i}`, name: `N${i}`, cost, revenue });
    }
    cases.push({ name: `Random#${t}`, budget: Math.floor(nextRand() * (sumCost + 5)), campaigns });
  }

  assert.equal(cases.length, 57);
  for (const tc of cases) {
    const res = runAllOptimizations(tc.budget, tc.campaigns);
    const optimalRevenue = exactExhaustive(tc.budget, tc.campaigns);
    assert.equal(res.dp.totalRevenue, optimalRevenue, `${tc.name} DP optimal`);
    assert.equal(res.bruteForce.totalRevenue, optimalRevenue, `${tc.name} BF optimal`);
    assert.equal(
      res.comparison.revenueDifference,
      res.dp.totalRevenue - res.greedy.totalRevenue,
      `${tc.name} revenueDifference`
    );

    for (const algo of [res.greedy, res.dp, res.bruteForce]) {
      const sumCost = algo.selectedCampaigns.reduce((s, c) => s + c.cost, 0);
      const sumRev = algo.selectedCampaigns.reduce((s, c) => s + c.revenue, 0);
      const expectedUtil = tc.budget === 0 ? 0 : Number(((sumCost / tc.budget) * 100).toFixed(2));
      assert.equal(sumCost, algo.totalCost);
      assert.equal(sumRev, algo.totalRevenue);
      assert.ok(algo.totalCost <= tc.budget);
      assert.equal(algo.unusedBudget, tc.budget - algo.totalCost);
      assert.equal(algo.budgetUtilization, expectedUtil);
      assert.equal(new Set(algo.selectedCampaignIds).size, algo.selectedCampaigns.length);
    }
  }
});

test('20. Documents Greedy Number cross-multiplication precision boundary and validates argument order', () => {
  const teamGreedy = require('../../algorithms/greedy');
  const a = { id: 'A', cost: 100000001, revenue: 100000002 };
  const b = { id: 'B', cost: 100000000, revenue: 100000001 };

  // Safe integers whose cross-product exceeds Number.MAX_SAFE_INTEGER lose 1 unit in float arithmetic
  assert.equal(Number.isSafeInteger(a.cost) && Number.isSafeInteger(a.revenue), true);
  assert.equal(Number.isSafeInteger(b.cost) && Number.isSafeInteger(b.revenue), true);
  assert.equal((b.revenue * a.cost) - (a.revenue * b.cost), 0);
  assert.equal((BigInt(b.revenue) * BigInt(a.cost)) - (BigInt(a.revenue) * BigInt(b.cost)), 1n);

  // Confirms unmodified team greedy preserves insertion order on float tie (coordinate BigInt fix with owner)
  const greedyResult = teamGreedy([a, b], 100000001);
  assert.deepEqual(greedyResult.selectedCampaigns, ['A']);

  // Confirms swapped (campaigns, budget) args fail fast with ValidationError instead of silently miscomputing
  assert.throws(() => runAllOptimizations([a, b], 10), ValidationError);
});

test('21. Backend validation rejects missing fields, null, arrays, strings, negatives, decimals, and unsafe integers', async () => {
  const srv = await startTestServer();
  try {
    // Top-level JSON literal null is rejected by Express strict JSON parsing with 400 INVALID_JSON
    const topLevelNullRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'null',
    });
    const topLevelNullData = await topLevelNullRes.json();
    assert.equal(topLevelNullRes.status, 400);
    assert.equal(topLevelNullData.error.code, 'INVALID_JSON');

    const invalidBodies = [
      JSON.stringify([]),
      JSON.stringify({ budget: null, campaigns: [] }),
      JSON.stringify({ budget: 10, campaigns: null }),
      JSON.stringify({ budget: [], campaigns: [] }),
      JSON.stringify({ budget: '10', campaigns: [] }),
      JSON.stringify({ budget: 10, campaigns: 'abc' }),
      JSON.stringify({ budget: -1, campaigns: [] }),
      JSON.stringify({ budget: 5.5, campaigns: [] }),
      JSON.stringify({ budget: Number.MAX_SAFE_INTEGER + 1, campaigns: [] }),
      JSON.stringify({ budget: 10, campaigns: [[]] }),
      JSON.stringify({ budget: 10, campaigns: [null] }),
      JSON.stringify({ budget: 10, campaigns: [{ cost: 2, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: null, cost: 2, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: [], cost: 2, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', name: null, cost: 2, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: null, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: [], revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: '5', revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 0, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: -5, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2.5, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: Number.MAX_SAFE_INTEGER + 1, revenue: 3 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: null }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: [] }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: '6' }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: -2 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: 3.5 }] }),
      JSON.stringify({ budget: 10, campaigns: [{ id: 'A', cost: 2, revenue: Number.MAX_SAFE_INTEGER + 1 }] }),
    ];

    for (const rawBody of invalidBodies) {
      const res = await fetch(`${srv.baseUrl}/api/optimize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
      });
      const data = await res.json();
      assert.equal(res.status, 400, `Expected 400 for body ${rawBody}`);
      assert.equal(data.error.code, 'VALIDATION_ERROR');
    }
  } finally {
    await srv.close();
  }
});

test('22. Exact resource limits and +1 beyond for DP budget/cells and Brute Force optimize/benchmark caps', async () => {
  const srv = await startTestServer();
  try {
    // Exact DEFAULT_MAX_BUDGET (1,000,000) passes with empty campaigns; +1 fails
    const maxBudgetRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: DEFAULT_MAX_BUDGET, campaigns: [] }),
    });
    assert.equal(maxBudgetRes.status, 200);

    const overBudgetRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: DEFAULT_MAX_BUDGET + 1, campaigns: [] }),
    });
    assert.equal(overBudgetRes.status, 400);

    // Exact DEFAULT_MAX_DP_CELLS: (5 + 1) * (999,999 + 1) = 6,000,000 passes; budget 1,000,000 (6,000,006) fails
    const fiveCampaigns = Array.from({ length: 5 }, (_, i) => ({
      id: `DP${i + 1}`,
      cost: 200_000,
      revenue: 10 + i,
    }));
    const exactCellsRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 999_999, campaigns: fiveCampaigns }),
    });
    const exactCellsData = await exactCellsRes.json();
    assert.equal(exactCellsRes.status, 200);
    assert.equal(exactCellsData.dp.totalRevenue, 50);

    const overCellsRes = await fetch(`${srv.baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ budget: 1_000_000, campaigns: fiveCampaigns }),
    });
    assert.equal(overCellsRes.status, 400);

    // Benchmark Brute Force exact boundary: n=15 executes BF; n=16 skips BF
    const bfCapRes = await fetch(`${srv.baseUrl}/api/benchmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        seed: 20261211,
        warmupRuns: 0,
        repetitions: 1,
        campaignCounts: [BENCHMARK_LIMITS.maxBruteForceCampaigns, BENCHMARK_LIMITS.maxBruteForceCampaigns + 1],
        scalingBudget: 200,
        budgetScalingCampaignCount: 5,
        budgetScalingBudgets: [50],
      }),
    });
    const bfCapData = await bfCapRes.json();
    assert.equal(bfCapRes.status, 200);

    const atCap = bfCapData.comparisons.find(
      (c) => c.scenarioId === `campaign-scaling-${BENCHMARK_LIMITS.maxBruteForceCampaigns}`
    );
    const overCap = bfCapData.comparisons.find(
      (c) => c.scenarioId === `campaign-scaling-${BENCHMARK_LIMITS.maxBruteForceCampaigns + 1}`
    );
    assert.equal(atCap.bruteForceSkipped, false);
    assert.equal(atCap.bruteForceRevenue, atCap.dpRevenue);
    assert.equal(overCap.bruteForceSkipped, true);
    assert.equal(overCap.bruteForceRevenue, null);
  } finally {
    await srv.close();
  }
});

test('23. Benchmark reproducibility and identical dataset delivery across Greedy, DP, and Brute Force', async () => {
  const srv = await startTestServer();
  try {
    const body = JSON.stringify({
      seed: 987654,
      warmupRuns: 1,
      repetitions: 2,
      campaignCounts: [8, 12],
      scalingBudget: 250,
      budgetScalingCampaignCount: 10,
      budgetScalingBudgets: [100, 300],
    });

    const [res1, res2] = await Promise.all([
      fetch(`${srv.baseUrl}/api/benchmark`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
      fetch(`${srv.baseUrl}/api/benchmark`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
    ]);
    const [data1, data2] = await Promise.all([res1.json(), res2.json()]);

    assert.equal(res1.status, 200);
    assert.equal(res2.status, 200);

    const stripTiming = (rows) =>
      rows.map(({ greedyTimeMs, dpTimeMs, bruteForceTimeMs, ...deterministic }) => deterministic);

    assert.deepEqual(stripTiming(data1.comparisons), stripTiming(data2.comparisons));

    // Verify all algorithms evaluated identical dataset contents without mutating source dataset
    const dataset = generateCampaignDataset({ count: 10, seed: 987654 });
    const snapshot = JSON.stringify(dataset);
    const scenarioOutcome = benchmarkScenario({
      scenarioId: 'identical-dataset-check',
      category: 'unit',
      label: 'Identical input verification',
      budget: 250,
      campaigns: dataset,
      warmupRuns: 0,
      repetitions: 2,
    });
    assert.equal(JSON.stringify(dataset), snapshot);
    assert.equal(scenarioOutcome.comparison.dpRevenue, scenarioOutcome.comparison.bruteForceRevenue);
    assert.equal(scenarioOutcome.records.every((r) => r.campaignCount === 10 && r.budget === 250), true);
  } finally {
    await srv.close();
  }
});
