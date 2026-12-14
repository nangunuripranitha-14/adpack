'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { runGreedy, runKnapsackDP, runBruteForce } = require('../services/algorithmRunner');
const { ValidationError, validateDpResourceLimits, MODEL_ASSUMPTIONS } = require('../services/validation');

const DEFAULT_BENCHMARK_CONFIG = {
  seed: 20261211,
  warmupRuns: 5,
  repetitions: 15,
  resourceCounts: [10, 20, 30],
  scalingBudget: 5000,
  budgetScalingResourceCount: 20,
  budgetScalingBudgets: [2500, 5000, 10000, 20000, 30000],
};

const BENCHMARK_LIMITS = {
  maxResourceCount: 100,
  maxBudget: 50_000,
  maxScenarios: 15,
  maxWarmupRuns: 20,
  maxRepetitions: 50,
  // Brute Force runs O(2^n) per repetition; cap multi-repetition benchmarks at 15.
  maxBruteForceResources: 15,
  // Cap aggregate DP cell evaluations across all scenarios * (warmupRuns + repetitions).
  maxTotalWorkCells: 50_000_000,
};

const ILLUSTRATIVE_PROVIDERS = ['AWS', 'Azure', 'GCP'];
const ILLUSTRATIVE_CATEGORIES = ['compute', 'database', 'storage', 'cache'];

function createSeededRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates deterministic, illustrative cloud resource datasets (INR monthlyCost
 * and user-scale Capacity Units) for reproducible benchmarking.
 */
function generateResourceDataset({
  count,
  seed,
  minCost = 500,
  maxCost = 4500,
  minCapacity = 5,
  maxCapacity = 120,
}) {
  const rng = createSeededRng(seed);
  const resources = [];

  for (let i = 1; i <= count; i++) {
    const monthlyCost = minCost + Math.floor(rng() * (maxCost - minCost + 1));
    const capacity = minCapacity + Math.floor(rng() * (maxCapacity - minCapacity + 1));
    const padded = String(i).padStart(2, '0');
    resources.push({
      id: `RES-${padded}`,
      name: `Cloud Resource ${padded}`,
      provider: ILLUSTRATIVE_PROVIDERS[(i - 1) % ILLUSTRATIVE_PROVIDERS.length],
      category: ILLUSTRATIVE_CATEGORIES[(i - 1) % ILLUSTRATIVE_CATEGORIES.length],
      monthlyCost,
      capacity,
    });
  }

  return resources;
}

function computeMedian(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function validateBenchmarkConfig(rawConfig = {}) {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    throw new ValidationError('Benchmark configuration must be a JSON object.');
  }

  const config = {
    seed: rawConfig.seed ?? DEFAULT_BENCHMARK_CONFIG.seed,
    warmupRuns: rawConfig.warmupRuns ?? DEFAULT_BENCHMARK_CONFIG.warmupRuns,
    repetitions: rawConfig.repetitions ?? DEFAULT_BENCHMARK_CONFIG.repetitions,
    resourceCounts: rawConfig.resourceCounts ?? DEFAULT_BENCHMARK_CONFIG.resourceCounts,
    scalingBudget: rawConfig.scalingBudget ?? DEFAULT_BENCHMARK_CONFIG.scalingBudget,
    budgetScalingResourceCount:
      rawConfig.budgetScalingResourceCount ??
      DEFAULT_BENCHMARK_CONFIG.budgetScalingResourceCount,
    budgetScalingBudgets:
      rawConfig.budgetScalingBudgets ?? DEFAULT_BENCHMARK_CONFIG.budgetScalingBudgets,
  };

  if (!Number.isSafeInteger(config.seed)) {
    throw new ValidationError('seed must be an integer.');
  }
  if (
    !Number.isSafeInteger(config.warmupRuns) ||
    config.warmupRuns < 0 ||
    config.warmupRuns > BENCHMARK_LIMITS.maxWarmupRuns
  ) {
    throw new ValidationError(
      `warmupRuns must be an integer between 0 and ${BENCHMARK_LIMITS.maxWarmupRuns}.`
    );
  }
  if (
    !Number.isSafeInteger(config.repetitions) ||
    config.repetitions < 1 ||
    config.repetitions > BENCHMARK_LIMITS.maxRepetitions
  ) {
    throw new ValidationError(
      `repetitions must be an integer between 1 and ${BENCHMARK_LIMITS.maxRepetitions}.`
    );
  }
  if (!Array.isArray(config.resourceCounts) || config.resourceCounts.length === 0) {
    throw new ValidationError('resourceCounts must be a non-empty array of integers.');
  }
  if (!Array.isArray(config.budgetScalingBudgets) || config.budgetScalingBudgets.length === 0) {
    throw new ValidationError('budgetScalingBudgets must be a non-empty array of integers.');
  }

  for (const count of config.resourceCounts) {
    if (!Number.isSafeInteger(count) || count < 1 || count > BENCHMARK_LIMITS.maxResourceCount) {
      throw new ValidationError(
        `Each resourceCount must be an integer between 1 and ${BENCHMARK_LIMITS.maxResourceCount}.`
      );
    }
  }

  if (
    !Number.isSafeInteger(config.budgetScalingResourceCount) ||
    config.budgetScalingResourceCount < 1 ||
    config.budgetScalingResourceCount > BENCHMARK_LIMITS.maxResourceCount
  ) {
    throw new ValidationError(
      `budgetScalingResourceCount must be an integer between 1 and ${BENCHMARK_LIMITS.maxResourceCount}.`
    );
  }

  if (
    !Number.isSafeInteger(config.scalingBudget) ||
    config.scalingBudget < 1 ||
    config.scalingBudget > BENCHMARK_LIMITS.maxBudget
  ) {
    throw new ValidationError(
      `scalingBudget must be an integer between 1 and ${BENCHMARK_LIMITS.maxBudget}.`
    );
  }

  for (const budget of config.budgetScalingBudgets) {
    if (!Number.isSafeInteger(budget) || budget < 1 || budget > BENCHMARK_LIMITS.maxBudget) {
      throw new ValidationError(
        `Each budget in budgetScalingBudgets must be an integer between 1 and ${BENCHMARK_LIMITS.maxBudget}.`
      );
    }
  }

  const totalScenarios =
    config.resourceCounts.length + config.budgetScalingBudgets.length + 1;
  if (totalScenarios > BENCHMARK_LIMITS.maxScenarios) {
    throw new ValidationError(
      `Total scenario count (${totalScenarios}) exceeds the limit of ${BENCHMARK_LIMITS.maxScenarios}.`
    );
  }

  let totalDpCellsPerRun = (3 + 1) * (25000 + 1); // CloudWise EC2 counterexample
  for (const count of config.resourceCounts) {
    validateDpResourceLimits(count, config.scalingBudget, {
      maxBudget: BENCHMARK_LIMITS.maxBudget,
    });
    totalDpCellsPerRun += (count + 1) * (config.scalingBudget + 1);
  }
  for (const budget of config.budgetScalingBudgets) {
    validateDpResourceLimits(config.budgetScalingResourceCount, budget, {
      maxBudget: BENCHMARK_LIMITS.maxBudget,
    });
    totalDpCellsPerRun += (config.budgetScalingResourceCount + 1) * (budget + 1);
  }

  const runsPerScenario = config.warmupRuns + config.repetitions;
  const totalWorkCells = totalDpCellsPerRun * runsPerScenario;
  if (totalWorkCells > BENCHMARK_LIMITS.maxTotalWorkCells) {
    throw new ValidationError(
      `Total benchmark workload (${totalWorkCells} DP cell evaluations across ${totalScenarios} scenarios and ${runsPerScenario} runs each) exceeds the safety limit of ${BENCHMARK_LIMITS.maxTotalWorkCells}.`
    );
  }

  return config;
}

function verifyFeasibility(result, budget, inputResources) {
  if (result.totalCost > budget) {
    throw new Error(
      `Feasibility violation in ${result.algorithm}: totalCost ${result.totalCost} > budget ${budget}`
    );
  }

  const inputById = new Map(inputResources.map((r) => [r.id, r]));
  const seen = new Set();
  let costSum = 0;
  let capacitySum = 0;

  for (const item of result.selectedResources) {
    if (!inputById.has(item.id)) {
      throw new Error(`Feasibility violation: unknown selected ID ${item.id}`);
    }
    if (seen.has(item.id)) {
      throw new Error(`Feasibility violation: duplicate selected ID ${item.id}`);
    }
    seen.add(item.id);
    const original = inputById.get(item.id);
    costSum += original.monthlyCost;
    capacitySum += original.capacity;
  }

  if (costSum !== result.totalCost || capacitySum !== result.totalCapacity) {
    throw new Error(`Consistency violation in ${result.algorithm} totals.`);
  }
}

function benchmarkScenario({
  scenarioId,
  category,
  label,
  budget,
  resources,
  warmupRuns,
  repetitions,
}) {
  const inputSnapshot = JSON.stringify(resources);
  const runBrute = resources.length <= BENCHMARK_LIMITS.maxBruteForceResources;

  for (let w = 0; w < warmupRuns; w++) {
    runGreedy(budget, resources);
    runKnapsackDP(budget, resources);
    if (runBrute) {
      runBruteForce(budget, resources, {
        maxResources: BENCHMARK_LIMITS.maxBruteForceResources,
      });
    }
  }

  const greedyTimes = [];
  const dpTimes = [];
  const bruteTimes = [];
  let greedyResult = null;
  let dpResult = null;
  let bruteResult = null;

  for (let r = 0; r < repetitions; r++) {
    greedyResult = runGreedy(budget, resources);
    greedyTimes.push(greedyResult.executionTimeMs);

    dpResult = runKnapsackDP(budget, resources);
    dpTimes.push(dpResult.executionTimeMs);

    if (runBrute) {
      bruteResult = runBruteForce(budget, resources, {
        maxResources: BENCHMARK_LIMITS.maxBruteForceResources,
      });
      bruteTimes.push(bruteResult.executionTimeMs);
    }
  }

  if (JSON.stringify(resources) !== inputSnapshot) {
    throw new Error(`Input mutation detected in scenario ${scenarioId}`);
  }

  verifyFeasibility(greedyResult, budget, resources);
  verifyFeasibility(dpResult, budget, resources);
  if (bruteResult) {
    verifyFeasibility(bruteResult, budget, resources);
  }

  const greedyMedianMs = Number(computeMedian(greedyTimes).toFixed(4));
  const dpMedianMs = Number(computeMedian(dpTimes).toFixed(4));
  const bruteMedianMs = bruteResult ? Number(computeMedian(bruteTimes).toFixed(4)) : null;

  const buildRecord = (result, medianTimeMs) => ({
    scenarioId,
    category,
    label,
    resourceCount: resources.length,
    budget,
    algorithm: result.algorithm,
    selectedResourceCount: result.selectedResources.length,
    totalCost: result.totalCost,
    totalCapacity: result.totalCapacity,
    unusedBudget: result.unusedBudget,
    budgetUtilization: result.budgetUtilization,
    executionTimeMs: medianTimeMs,
  });

  const records = [
    buildRecord(greedyResult, greedyMedianMs),
    buildRecord(dpResult, dpMedianMs),
  ];
  if (bruteResult) {
    records.push(buildRecord(bruteResult, bruteMedianMs));
  }

  const capacityGap = dpResult.totalCapacity - greedyResult.totalCapacity;
  const percentageImprovement =
    greedyResult.totalCapacity > 0
      ? Number(((capacityGap / greedyResult.totalCapacity) * 100).toFixed(2))
      : null;
  const greedyShortfallPercentage =
    dpResult.totalCapacity > 0
      ? Number(((capacityGap / dpResult.totalCapacity) * 100).toFixed(2))
      : null;

  return {
    records,
    comparison: {
      scenarioId,
      category,
      label,
      resourceCount: resources.length,
      budget,
      greedyCapacity: greedyResult.totalCapacity,
      dpCapacity: dpResult.totalCapacity,
      bruteForceCapacity: bruteResult ? bruteResult.totalCapacity : null,
      bruteForceSkipped: !runBrute,
      capacityGap,
      percentageImprovement,
      greedyShortfallPercentage,
      greedyUtilization: greedyResult.budgetUtilization,
      dpUtilization: dpResult.budgetUtilization,
      greedyTimeMs: greedyMedianMs,
      dpTimeMs: dpMedianMs,
      bruteForceTimeMs: bruteMedianMs,
    },
  };
}

function runBenchmarkSuite(rawConfig = {}) {
  const config = validateBenchmarkConfig(rawConfig);
  const scenarios = [];

  config.resourceCounts.forEach((count, index) => {
    const datasetSeed = config.seed + index * 101;
    const resources = generateResourceDataset({ count, seed: datasetSeed });
    scenarios.push({
      scenarioId: `resource-scaling-${count}`,
      category: 'resource-count-scaling',
      label: `${count} Resources (Budget ₹${config.scalingBudget})`,
      budget: config.scalingBudget,
      resources,
    });
  });

  const fixedDataset = generateResourceDataset({
    count: config.budgetScalingResourceCount,
    seed: config.seed + 999,
  });
  for (const budget of config.budgetScalingBudgets) {
    scenarios.push({
      scenarioId: `budget-scaling-${budget}`,
      category: 'budget-scaling',
      label: `${config.budgetScalingResourceCount} Resources (Budget ₹${budget})`,
      budget,
      resources: fixedDataset,
    });
  }

  scenarios.push({
    scenarioId: 'cloudwise-example',
    category: 'deterministic-counterexample',
    label: 'CloudWise EC2 Example (Greedy=40 vs DP=50)',
    budget: 25000,
    resources: [
      { id: 'ec2-small', name: 'EC2 Small', provider: 'AWS', category: 'compute', monthlyCost: 5000, capacity: 10 },
      { id: 'ec2-medium', name: 'EC2 Medium', provider: 'AWS', category: 'compute', monthlyCost: 10000, capacity: 30 },
      { id: 'ec2-large', name: 'EC2 Large', provider: 'AWS', category: 'compute', monthlyCost: 20000, capacity: 40 },
    ],
  });

  const records = [];
  const comparisons = [];

  for (const scenario of scenarios) {
    const outcome = benchmarkScenario({
      ...scenario,
      warmupRuns: config.warmupRuns,
      repetitions: config.repetitions,
    });
    records.push(...outcome.records);
    comparisons.push(outcome.comparison);
  }

  const cpus = os.cpus();

  return {
    metadata: {
      generatedAt: new Date().toISOString(),
      seed: config.seed,
      warmupRuns: config.warmupRuns,
      repetitions: config.repetitions,
      aggregation: 'median',
      timer: 'process.hrtime.bigint()',
      currency: MODEL_ASSUMPTIONS.currency,
      capacityUnit: MODEL_ASSUMPTIONS.capacityUnit,
      bruteForceBenchmarkCap: BENCHMARK_LIMITS.maxBruteForceResources,
      environment: {
        nodeVersion: process.version,
        platform: os.platform(),
        arch: os.arch(),
        cpuModel: cpus.length > 0 ? cpus[0].model : 'unknown',
        cpuCores: cpus.length,
        totalMemoryMB: Math.round(os.totalmem() / (1024 * 1024)),
      },
      config,
    },
    records,
    comparisons,
  };
}

function formatResultsAsCsv(records) {
  const headers = [
    'scenario_id',
    'category',
    'label',
    'resource_count',
    'budget',
    'algorithm',
    'selected_resource_count',
    'total_cost',
    'total_capacity',
    'unused_budget',
    'budget_utilization_pct',
    'execution_time_ms',
  ];

  const escapeCell = (val) => {
    const str = String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) =>
    [
      r.scenarioId,
      r.category,
      r.label,
      r.resourceCount,
      r.budget,
      r.algorithm,
      r.selectedResourceCount,
      r.totalCost,
      r.totalCapacity,
      r.unusedBudget,
      r.budgetUtilization,
      r.executionTimeMs,
    ]
      .map(escapeCell)
      .join(',')
  );

  return `${headers.join(',')}\n${rows.join('\n')}\n`;
}

if (require.main === module) {
  const results = runBenchmarkSuite();
  const jsonPath = path.join(__dirname, 'results.json');
  const csvPath = path.join(__dirname, 'results.csv');
  fs.writeFileSync(jsonPath, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
  fs.writeFileSync(csvPath, formatResultsAsCsv(results.records), 'utf8');
  console.log(`Benchmark completed (${results.comparisons.length} scenarios).`);
  console.log(`JSON written to: ${jsonPath}`);
  console.log(`CSV written to:  ${csvPath}`);
}

module.exports = {
  DEFAULT_BENCHMARK_CONFIG,
  BENCHMARK_LIMITS,
  createSeededRng,
  generateResourceDataset,
  computeMedian,
  validateBenchmarkConfig,
  benchmarkScenario,
  runBenchmarkSuite,
  formatResultsAsCsv,
};
