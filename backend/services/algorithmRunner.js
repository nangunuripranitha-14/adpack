'use strict';

const teamBruteForce = require('../../algorithms/bruteForce');
const teamGreedy = require('../../algorithms/greedy');
const teamKnapsack = require('../../algorithms/knapsack');

const {
  DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS,
  ValidationError,
  validateOptimizationInput,
  validateDpResourceLimits,
  buildOptimizationResult,
} = require('./validation');

/**
 * Maps selected campaign IDs returned by the team algorithms back to enriched
 * campaign objects with cost, expected revenue, and ratio.
 *
 * @param {Array<string>} selectedIds
 * @param {Array<{ id: string, name: string, cost: number, revenue: number }>} normalizedCampaigns
 * @returns {Array<{ id: string, name: string, cost: number, revenue: number, ratio: number }>}
 */
function hydrateSelectedCampaigns(selectedIds, normalizedCampaigns) {
  const byId = new Map(normalizedCampaigns.map((c) => [c.id, c]));
  return selectedIds.map((id) => {
    const campaign = byId.get(id);
    if (!campaign) {
      throw new Error(`Algorithm returned unknown campaign ID: "${id}".`);
    }
    return {
      id: campaign.id,
      name: campaign.name,
      cost: campaign.cost,
      revenue: campaign.revenue,
      ratio: Number((campaign.revenue / campaign.cost).toFixed(4)),
    };
  });
}

/**
 * Executes a team algorithm function `(campaigns, budget)` on a cloned snapshot
 * with high-resolution timing and returns a standardized result structure.
 *
 * @param {'brute-force' | 'greedy' | 'dp'} algorithmName
 * @param {(campaigns: Array<Object>, budget: number) => Object} algorithmFn
 * @param {number} validBudget
 * @param {Array<Object>} normalizedCampaigns
 * @returns {Object}
 */
function executeTimedAlgorithm(algorithmName, algorithmFn, validBudget, normalizedCampaigns) {
  const clonedInput = normalizedCampaigns.map((c) => ({ ...c }));

  const startNs = process.hrtime.bigint();
  const rawResult = algorithmFn(clonedInput, validBudget);
  const executionTimeMs = Number(process.hrtime.bigint() - startNs) / 1e6;

  const selectedCampaigns = hydrateSelectedCampaigns(
    rawResult.selectedCampaigns,
    normalizedCampaigns
  );

  const standardized = buildOptimizationResult({
    algorithm: algorithmName,
    selectedCampaigns,
    budget: validBudget,
    executionTimeMs,
  });

  if (
    standardized.totalCost !== rawResult.totalCost ||
    standardized.totalRevenue !== rawResult.totalRevenue
  ) {
    throw new Error(`Result consistency mismatch detected in ${algorithmName} output.`);
  }

  return standardized;
}

/**
 * Runs the team's Greedy algorithm with standardized validation and output.
 */
function runGreedy(budget, campaigns) {
  const { budget: validBudget, campaigns: normalizedCampaigns } =
    validateOptimizationInput(budget, campaigns);
  return executeTimedAlgorithm('greedy', teamGreedy, validBudget, normalizedCampaigns);
}

/**
 * Runs the team's 0/1 Knapsack DP algorithm with resource bounds and standardized output.
 */
function runKnapsackDP(budget, campaigns, options = {}) {
  const { budget: validBudget, campaigns: normalizedCampaigns } =
    validateOptimizationInput(budget, campaigns);

  validateDpResourceLimits(normalizedCampaigns.length, validBudget, options);
  return executeTimedAlgorithm('dp', teamKnapsack, validBudget, normalizedCampaigns);
}

/**
 * Runs the team's Brute Force algorithm with an input-size limit (default 20)
 * to protect the server from exponential O(2^n) blocking.
 */
function runBruteForce(budget, campaigns, options = {}) {
  const { budget: validBudget, campaigns: normalizedCampaigns } =
    validateOptimizationInput(budget, campaigns);

  const maxCampaigns = options.maxCampaigns ?? DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS;
  if (!Number.isSafeInteger(maxCampaigns) || maxCampaigns < 0) {
    throw new ValidationError('maxCampaigns option must be a non-negative safe integer.');
  }

  if (normalizedCampaigns.length > maxCampaigns) {
    throw new ValidationError(
      `Brute Force supports at most ${maxCampaigns} campaigns due to O(2^n) complexity; received ${normalizedCampaigns.length}.`
    );
  }

  return executeTimedAlgorithm('brute-force', teamBruteForce, validBudget, normalizedCampaigns);
}

/**
 * Executes Greedy, 0/1 Knapsack DP, and (when within limit) Brute Force
 * on identical validated inputs and computes algorithm comparison metrics.
 *
 * @param {number} budget
 * @param {Array<Object>} campaigns
 * @param {{ maxBudget?: number, maxCells?: number, maxBruteForceCampaigns?: number }} [options]
 * @returns {Object}
 */
function runAllOptimizations(budget, campaigns, options = {}) {
  const { budget: validBudget, campaigns: normalizedCampaigns } =
    validateOptimizationInput(budget, campaigns);

  const maxBruteForceCampaigns =
    options.maxBruteForceCampaigns ?? DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS;

  validateDpResourceLimits(normalizedCampaigns.length, validBudget, options);

  const dp = executeTimedAlgorithm('dp', teamKnapsack, validBudget, normalizedCampaigns);
  const greedy = executeTimedAlgorithm('greedy', teamGreedy, validBudget, normalizedCampaigns);

  const bruteForceAvailable = normalizedCampaigns.length <= maxBruteForceCampaigns;
  const bruteForce = bruteForceAvailable
    ? executeTimedAlgorithm('brute-force', teamBruteForce, validBudget, normalizedCampaigns)
    : null;

  const revenueDifference = dp.totalRevenue - greedy.totalRevenue;
  const percentageImprovement =
    greedy.totalRevenue > 0
      ? Number(((revenueDifference / greedy.totalRevenue) * 100).toFixed(2))
      : null;

  return {
    budget: validBudget,
    campaignCount: normalizedCampaigns.length,
    greedy,
    dp,
    bruteForce,
    bruteForceAvailable,
    bruteForceMessage: bruteForceAvailable
      ? null
      : `Brute Force was skipped because ${normalizedCampaigns.length} campaigns exceeds the ${maxBruteForceCampaigns}-campaign limit for O(2^n) execution.`,
    comparison: {
      revenueDifference,
      percentageImprovement,
      bruteForceRevenueDifference: bruteForce ? dp.totalRevenue - bruteForce.totalRevenue : null,
      budgetUtilization: {
        greedy: greedy.budgetUtilization,
        dp: dp.budgetUtilization,
        bruteForce: bruteForce ? bruteForce.budgetUtilization : null,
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
