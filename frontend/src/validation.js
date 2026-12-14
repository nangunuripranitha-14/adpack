/**
 * Parses a number or numeric string strictly as a base-10 safe integer.
 * Rejects empty/whitespace strings, decimals, scientific notation, booleans,
 * null/undefined, Infinity/NaN, and unsafe integers beyond Number.MAX_SAFE_INTEGER.
 *
 * @param {unknown} raw
 * @returns {number | null}
 */
export function parseStrictSafeInteger(raw) {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) ? raw : null;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }

  return null;
}

/**
 * Validates and normalizes CloudWise budget, optional currentDeploymentCost baseline,
 * and independent optional cloud resources consistently with backend/services/validation.js.
 *
 * @param {unknown} budget
 * @param {Array<Record<string, unknown>>} resources
 * @param {unknown} [currentDeploymentCost]
 */
export function validateOptimizationForm(budget, resources, currentDeploymentCost = '') {
  const parsedBudget = parseStrictSafeInteger(budget);
  if (parsedBudget === null || parsedBudget < 0) {
    return {
      ok: false,
      error: 'Monthly budget must be a non-negative safe integer in INR (e.g., 0, 5000, 25000).',
    };
  }

  let parsedCurrentCost = null;
  const hasBaselineInput =
    currentDeploymentCost !== undefined &&
    currentDeploymentCost !== null &&
    String(currentDeploymentCost).trim() !== '';

  if (hasBaselineInput) {
    parsedCurrentCost = parseStrictSafeInteger(currentDeploymentCost);
    if (parsedCurrentCost === null || parsedCurrentCost < 0) {
      return {
        ok: false,
        error: 'Current monthly spend baseline must be a non-negative safe integer when provided.',
      };
    }
  }

  if (!Array.isArray(resources)) {
    return { ok: false, error: 'Resources must be a list.' };
  }

  const seenIds = new Set();
  const payloadResources = [];
  let totalPossibleCost = 0n;
  let totalPossibleCapacity = 0n;

  for (let i = 0; i < resources.length; i += 1) {
    const r = resources[i];
    if (!r || typeof r !== 'object' || Array.isArray(r)) {
      return { ok: false, error: `Resource row ${i + 1} is invalid.` };
    }

    const id = typeof r.id === 'string' ? r.id.trim() : '';
    if (!id) {
      return { ok: false, error: `Resource row ${i + 1} must have a non-empty ID.` };
    }
    if (seenIds.has(id)) {
      return {
        ok: false,
        error: `Duplicate resource ID found: "${id}". Each resource ID must be unique.`,
      };
    }
    seenIds.add(id);

    const name =
      typeof r.name === 'string' && r.name.trim().length > 0 ? r.name.trim() : id;
    const provider =
      typeof r.provider === 'string' && r.provider.trim().length > 0
        ? r.provider.trim()
        : 'Unspecified';
    const category =
      typeof r.category === 'string' && r.category.trim().length > 0
        ? r.category.trim()
        : 'general';

    const monthlyCost = parseStrictSafeInteger(r.monthlyCost);
    if (monthlyCost === null || monthlyCost <= 0) {
      return {
        ok: false,
        error: `Resource "${id}" must have a positive safe-integer monthlyCost.`,
      };
    }

    const capacity = parseStrictSafeInteger(r.capacity);
    if (capacity === null || capacity < 0) {
      return {
        ok: false,
        error: `Resource "${id}" must have a non-negative safe-integer capacity.`,
      };
    }

    totalPossibleCost += BigInt(monthlyCost);
    totalPossibleCapacity += BigInt(capacity);
    payloadResources.push({
      id,
      name,
      provider,
      category,
      monthlyCost,
      capacity,
    });
  }

  if (totalPossibleCost > BigInt(Number.MAX_SAFE_INTEGER)) {
    return {
      ok: false,
      error: 'Total monthlyCost across resources must not exceed Number.MAX_SAFE_INTEGER.',
    };
  }

  if (totalPossibleCapacity > BigInt(Number.MAX_SAFE_INTEGER)) {
    return {
      ok: false,
      error: 'Total capacity across resources must not exceed Number.MAX_SAFE_INTEGER.',
    };
  }

  return {
    ok: true,
    budget: parsedBudget,
    currentDeploymentCost: parsedCurrentCost,
    resources: payloadResources,
  };
}

/**
 * Builds a canonical input signature covering budget, baseline spend, and all
 * resource fields (excluding internal UI row keys) to detect when previously
 * computed optimization results no longer reflect current form inputs.
 */
export function buildOptimizationSignature(budget, currentDeploymentCost, resources) {
  const safeResources = Array.isArray(resources)
    ? resources.map((r) => ({
        id: String(r?.id ?? '').trim(),
        name: String(r?.name ?? '').trim(),
        provider: String(r?.provider ?? '').trim(),
        category: String(r?.category ?? '').trim(),
        monthlyCost: String(r?.monthlyCost ?? '').trim(),
        capacity: String(r?.capacity ?? '').trim(),
      }))
    : [];

  return JSON.stringify({
    budget: String(budget ?? '').trim(),
    currentDeploymentCost: String(currentDeploymentCost ?? '').trim(),
    resources: safeResources,
  });
}

/**
 * Client-side mirror of backend/benchmarks/benchmark.js BENCHMARK_LIMITS and
 * backend/services/validation.js DP safety limits.
 */
export const BENCHMARK_LIMITS = Object.freeze({
  seed: 20261211,
  warmupRuns: 5,
  repetitions: 15,
  budgetScalingResourceCount: 20,
  maxResourceCount: 100,
  maxBudget: 50000,
  maxScenarios: 15,
  maxDpCells: 6000000,
  maxTotalWorkCells: 50000000,
});

function parseBenchmarkIntegerList(rawText, { emptyMessage, itemMessage, min, max }) {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { ok: false, error: emptyMessage };
  }

  const parts = rawText.split(',');
  const parsedValues = [];

  for (const rawPart of parts) {
    const trimmed = rawPart.trim();
    if (!trimmed) {
      return { ok: false, error: itemMessage };
    }
    const parsed = parseStrictSafeInteger(trimmed);
    if (parsed === null || parsed < min || parsed > max) {
      return { ok: false, error: itemMessage };
    }
    parsedValues.push(parsed);
  }

  return { ok: true, values: parsedValues };
}

/**
 * Validates benchmark form inputs strictly against backend/benchmarks/benchmark.js limits.
 *
 * @param {{ resourceCountsText: string, scalingBudget: unknown, budgetsText: string }} input
 */
export function validateBenchmarkForm({
  resourceCountsText,
  scalingBudget,
  budgetsText,
}) {
  const countsResult = parseBenchmarkIntegerList(resourceCountsText, {
    emptyMessage: `Resource counts must be a non-empty comma-separated list of integers between 1 and ${BENCHMARK_LIMITS.maxResourceCount}.`,
    itemMessage: `Each resource count must be an integer between 1 and ${BENCHMARK_LIMITS.maxResourceCount}.`,
    min: 1,
    max: BENCHMARK_LIMITS.maxResourceCount,
  });
  if (!countsResult.ok) {
    return countsResult;
  }

  const parsedScalingBudget = parseStrictSafeInteger(scalingBudget);
  if (
    parsedScalingBudget === null ||
    parsedScalingBudget < 1 ||
    parsedScalingBudget > BENCHMARK_LIMITS.maxBudget
  ) {
    return {
      ok: false,
      error: `Dataset scaling budget must be an integer between ₹1 and ₹${BENCHMARK_LIMITS.maxBudget.toLocaleString('en-IN')}.`,
    };
  }

  const budgetsResult = parseBenchmarkIntegerList(budgetsText, {
    emptyMessage: `Budget scaling values must be a non-empty comma-separated list of integers between ₹1 and ₹${BENCHMARK_LIMITS.maxBudget.toLocaleString('en-IN')}.`,
    itemMessage: `Each budget scaling value must be an integer between ₹1 and ₹${BENCHMARK_LIMITS.maxBudget.toLocaleString('en-IN')}.`,
    min: 1,
    max: BENCHMARK_LIMITS.maxBudget,
  });
  if (!budgetsResult.ok) {
    return budgetsResult;
  }

  const resourceCounts = countsResult.values;
  const budgetScalingBudgets = budgetsResult.values;
  const totalScenarios = resourceCounts.length + budgetScalingBudgets.length + 1;

  if (totalScenarios > BENCHMARK_LIMITS.maxScenarios) {
    return {
      ok: false,
      error: `Total scenario count (${totalScenarios}) exceeds the limit of ${BENCHMARK_LIMITS.maxScenarios}.`,
    };
  }

  let totalDpCellsPerRun = (3 + 1) * (25000 + 1);
  for (const count of resourceCounts) {
    const requiredCells = (count + 1) * (parsedScalingBudget + 1);
    if (requiredCells > BENCHMARK_LIMITS.maxDpCells) {
      return {
        ok: false,
        error: `2D DP table size (${requiredCells} cells for ${count} resources and budget ₹${parsedScalingBudget}) exceeds the safety limit of ${BENCHMARK_LIMITS.maxDpCells} cells.`,
      };
    }
    totalDpCellsPerRun += requiredCells;
  }

  for (const b of budgetScalingBudgets) {
    const requiredCells = (BENCHMARK_LIMITS.budgetScalingResourceCount + 1) * (b + 1);
    if (requiredCells > BENCHMARK_LIMITS.maxDpCells) {
      return {
        ok: false,
        error: `2D DP table size (${requiredCells} cells for ${BENCHMARK_LIMITS.budgetScalingResourceCount} resources and budget ₹${b}) exceeds the safety limit of ${BENCHMARK_LIMITS.maxDpCells} cells.`,
      };
    }
    totalDpCellsPerRun += requiredCells;
  }

  const runsPerScenario = BENCHMARK_LIMITS.warmupRuns + BENCHMARK_LIMITS.repetitions;
  const totalWorkCells = totalDpCellsPerRun * runsPerScenario;
  if (totalWorkCells > BENCHMARK_LIMITS.maxTotalWorkCells) {
    return {
      ok: false,
      error: `Total benchmark workload (${totalWorkCells} DP cell evaluations across ${totalScenarios} scenarios and ${runsPerScenario} runs each) exceeds the safety limit of ${BENCHMARK_LIMITS.maxTotalWorkCells}.`,
    };
  }

  return {
    ok: true,
    config: {
      resourceCounts,
      scalingBudget: parsedScalingBudget,
      budgetScalingBudgets,
    },
  };
}
