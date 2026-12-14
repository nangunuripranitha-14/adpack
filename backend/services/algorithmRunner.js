'use strict';

const teamBruteForce = require('../../algorithms/bruteForce');
const teamGreedy = require('../../algorithms/greedy');
const teamKnapsack = require('../../algorithms/knapsack');

const {
  DEFAULT_MAX_BRUTE_FORCE_RESOURCES,
  MODEL_ASSUMPTIONS,
  ValidationError,
  validateOptimizationInput,
  validateDpResourceLimits,
  buildOptimizationResult,
} = require('./validation');

/**
 * Maps selected resource IDs returned by the algorithm modules back to enriched
 * resource objects with monthlyCost, capacity, provider, category, and ratio.
 */
function hydrateSelectedResources(selectedIds, normalizedResources) {
  const byId = new Map(normalizedResources.map((r) => [r.id, r]));
  return selectedIds.map((id) => {
    const resource = byId.get(id);
    if (!resource) {
      throw new Error(`Algorithm returned unknown resource ID: "${id}".`);
    }
    return {
      id: resource.id,
      name: resource.name,
      provider: resource.provider,
      category: resource.category,
      monthlyCost: resource.monthlyCost,
      capacity: resource.capacity,
      efficiencyRatio: Number((resource.capacity / resource.monthlyCost).toFixed(4)),
    };
  });
}

/**
 * Executes an algorithm function `(resources, budget)` on a cloned snapshot
 * with high-resolution timing and returns a standardized result structure.
 */
function executeTimedAlgorithm(
  algorithmName,
  algorithmFn,
  validBudget,
  normalizedResources,
  currentDeploymentCost = null
) {
  const clonedInput = normalizedResources.map((r) => ({ ...r }));

  const startNs = process.hrtime.bigint();
  const rawResult = algorithmFn(clonedInput, validBudget);
  const executionTimeMs = Number(process.hrtime.bigint() - startNs) / 1e6;

  const selectedResources = hydrateSelectedResources(
    rawResult.selectedResources,
    normalizedResources
  );

  const standardized = buildOptimizationResult({
    algorithm: algorithmName,
    selectedResources,
    budget: validBudget,
    currentDeploymentCost,
    executionTimeMs,
  });

  if (
    standardized.totalCost !== rawResult.totalCost ||
    standardized.totalCapacity !== rawResult.totalCapacity
  ) {
    throw new Error(`Result consistency mismatch detected in ${algorithmName} output.`);
  }

  return standardized;
}

/**
 * Runs the Greedy heuristic with standardized validation and output.
 */
function runGreedy(budget, resources, options = {}) {
  const { budget: validBudget, currentDeploymentCost, resources: normalizedResources } =
    validateOptimizationInput(budget, resources, options.currentDeploymentCost);
  return executeTimedAlgorithm(
    'greedy',
    teamGreedy,
    validBudget,
    normalizedResources,
    currentDeploymentCost
  );
}

/**
 * Runs 0/1 Knapsack DP with resource bounds and standardized output.
 */
function runKnapsackDP(budget, resources, options = {}) {
  const { budget: validBudget, currentDeploymentCost, resources: normalizedResources } =
    validateOptimizationInput(budget, resources, options.currentDeploymentCost);

  validateDpResourceLimits(normalizedResources.length, validBudget, options);
  return executeTimedAlgorithm(
    'dp',
    teamKnapsack,
    validBudget,
    normalizedResources,
    currentDeploymentCost
  );
}

/**
 * Runs Brute Force with an input-size limit (default 20) to prevent O(2^n) event-loop blocking.
 */
function runBruteForce(budget, resources, options = {}) {
  const { budget: validBudget, currentDeploymentCost, resources: normalizedResources } =
    validateOptimizationInput(budget, resources, options.currentDeploymentCost);

  const maxResources = options.maxResources ?? DEFAULT_MAX_BRUTE_FORCE_RESOURCES;
  if (!Number.isSafeInteger(maxResources) || maxResources < 0) {
    throw new ValidationError('maxResources option must be a non-negative safe integer.');
  }

  if (normalizedResources.length > maxResources) {
    throw new ValidationError(
      `Brute Force supports at most ${maxResources} resources due to O(2^n) complexity; received ${normalizedResources.length}.`
    );
  }

  return executeTimedAlgorithm(
    'brute-force',
    teamBruteForce,
    validBudget,
    normalizedResources,
    currentDeploymentCost
  );
}

/**
 * Executes Greedy, 0/1 Knapsack DP, and bounded Brute Force on identical validated
 * inputs and computes allocation, savings, and percentage comparison metrics.
 */
function runAllOptimizations(budget, resources, options = {}) {
  const { budget: validBudget, currentDeploymentCost, resources: normalizedResources } =
    validateOptimizationInput(budget, resources, options.currentDeploymentCost);

  const maxBruteForceResources =
    options.maxBruteForceResources ?? DEFAULT_MAX_BRUTE_FORCE_RESOURCES;
  if (!Number.isSafeInteger(maxBruteForceResources) || maxBruteForceResources < 0) {
    throw new ValidationError(
      'maxBruteForceResources option must be a non-negative safe integer.'
    );
  }

  validateDpResourceLimits(normalizedResources.length, validBudget, options);

  const dp = executeTimedAlgorithm(
    'dp',
    teamKnapsack,
    validBudget,
    normalizedResources,
    currentDeploymentCost
  );
  const greedy = executeTimedAlgorithm(
    'greedy',
    teamGreedy,
    validBudget,
    normalizedResources,
    currentDeploymentCost
  );

  const bruteForceAvailable = normalizedResources.length <= maxBruteForceResources;
  const bruteForce = bruteForceAvailable
    ? executeTimedAlgorithm(
        'brute-force',
        teamBruteForce,
        validBudget,
        normalizedResources,
        currentDeploymentCost
      )
    : null;

  const capacityDifference = dp.totalCapacity - greedy.totalCapacity;
  const percentageImprovement =
    greedy.totalCapacity > 0
      ? Number(((capacityDifference / greedy.totalCapacity) * 100).toFixed(2))
      : null;
  const greedyShortfallPercentage =
    dp.totalCapacity > 0
      ? Number(((capacityDifference / dp.totalCapacity) * 100).toFixed(2))
      : null;

  return {
    budget: validBudget,
    currency: MODEL_ASSUMPTIONS.currency,
    capacityUnit: MODEL_ASSUMPTIONS.capacityUnit,
    resourceCount: normalizedResources.length,
    currentDeploymentCost,
    modelAssumptions: MODEL_ASSUMPTIONS,
    greedy,
    dp,
    bruteForce,
    bruteForceAvailable,
    bruteForceMessage: bruteForceAvailable
      ? null
      : `Brute Force was skipped because ${normalizedResources.length} resources exceeds the ${maxBruteForceResources}-resource limit for O(2^n) execution.`,
    comparison: {
      capacityDifference,
      percentageImprovement,
      greedyShortfallPercentage,
      bruteForceCapacityDifference: bruteForce ? dp.totalCapacity - bruteForce.totalCapacity : null,
      budgetUtilization: {
        greedy: greedy.budgetUtilization,
        dp: dp.budgetUtilization,
        bruteForce: bruteForce ? bruteForce.budgetUtilization : null,
      },
      estimatedSavings: {
        greedy: greedy.estimatedSavings,
        dp: dp.estimatedSavings,
        bruteForce: bruteForce ? bruteForce.estimatedSavings : null,
      },
      executionTimeMs: {
        greedy: greedy.executionTimeMs,
        dp: dp.executionTimeMs,
        bruteForce: bruteForce ? bruteForce.executionTimeMs : null,
      },
    },
  };
}

module.exports = {
  runGreedy,
  runKnapsackDP,
  runBruteForce,
  runAllOptimizations,
};
