'use strict';

const DEFAULT_MAX_BUDGET = 1_000_000;
const DEFAULT_MAX_DP_CELLS = 6_000_000;
const DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS = 20;

/**
 * Custom error class for invalid optimization inputs or resource-limit violations.
 */
class ValidationError extends Error {
  /**
   * @param {string} message - Human-readable validation failure reason.
   */
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

/**
 * Validates and normalizes optimization budget and campaign array.
 * Allows empty campaign arrays and zero budget as valid inputs.
 *
 * @param {number} budget
 * @param {Array<Object>} campaigns
 * @returns {{ budget: number, campaigns: Array<{ id: string, name: string, cost: number, revenue: number }> }}
 * @throws {ValidationError}
 */
function validateOptimizationInput(budget, campaigns) {
  if (!Number.isSafeInteger(budget) || budget < 0) {
    throw new ValidationError('Budget must be a non-negative safe integer.');
  }

  if (!Array.isArray(campaigns)) {
    throw new ValidationError('Campaigns must be an array.');
  }

  const seenIds = new Set();
  const normalizedCampaigns = campaigns.map((campaign, index) => {
    if (!campaign || typeof campaign !== 'object' || Array.isArray(campaign)) {
      throw new ValidationError(`Campaign at index ${index} must be a JSON object.`);
    }

    if (typeof campaign.id !== 'string' || campaign.id.trim().length === 0) {
      throw new ValidationError(`Campaign at index ${index} must have a non-empty string id.`);
    }

    const id = campaign.id.trim();
    if (seenIds.has(id)) {
      throw new ValidationError(`Duplicate campaign ID found: "${id}".`);
    }
    seenIds.add(id);

    let name = id;
    if (campaign.name !== undefined) {
      if (typeof campaign.name !== 'string' || campaign.name.trim().length === 0) {
        throw new ValidationError(`Campaign "${id}" must have a non-empty string name.`);
      }
      name = campaign.name.trim();
    }

    if (!Number.isSafeInteger(campaign.cost) || campaign.cost <= 0) {
      throw new ValidationError(`Campaign "${id}" must have a positive safe-integer cost.`);
    }

    if (!Number.isSafeInteger(campaign.revenue) || campaign.revenue < 0) {
      throw new ValidationError(`Campaign "${id}" must have a non-negative safe-integer revenue.`);
    }

    return {
      id,
      name,
      cost: campaign.cost,
      revenue: campaign.revenue,
    };
  });

  const maxPossibleRevenue = normalizedCampaigns.reduce(
    (sum, campaign) => sum + BigInt(campaign.revenue),
    0n
  );
  if (maxPossibleRevenue > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ValidationError(
      'Total expected revenue across campaigns must not exceed Number.MAX_SAFE_INTEGER.'
    );
  }

  return { budget, campaigns: normalizedCampaigns };
}

/**
 * Enforces resource bounds before invoking the 2D DP implementation so large
 * budgets cannot allocate excessive memory.
 *
 * @param {number} campaignCount
 * @param {number} budget
 * @param {{ maxBudget?: number, maxCells?: number }} [options]
 */
function validateDpResourceLimits(campaignCount, budget, options = {}) {
  const maxBudget = options.maxBudget ?? DEFAULT_MAX_BUDGET;
  const maxCells = options.maxCells ?? DEFAULT_MAX_DP_CELLS;

  if (!Number.isSafeInteger(maxBudget) || maxBudget < 0) {
    throw new ValidationError('maxBudget option must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(maxCells) || maxCells < 1) {
    throw new ValidationError('maxCells option must be a positive safe integer.');
  }

  if (budget > maxBudget) {
    throw new ValidationError(
      `Budget (${budget}) exceeds the maximum supported DP budget limit of ${maxBudget}.`
    );
  }

  const requiredCells = (campaignCount + 1) * (budget + 1);
  if (requiredCells > maxCells) {
    throw new ValidationError(
      `2D DP table size (${requiredCells} cells for ${campaignCount} campaigns and budget ${budget}) exceeds the safety limit of ${maxCells} cells.`
    );
  }
}

/**
 * Builds a uniform result shape across Brute Force, Greedy, and DP.
 *
 * @param {Object} params
 * @param {'brute-force' | 'greedy' | 'dp'} params.algorithm
 * @param {Array<{ id: string, name: string, cost: number, revenue: number, ratio: number }>} params.selectedCampaigns
 * @param {number} params.budget
 * @param {number} params.executionTimeMs
 * @returns {Object}
 */
function buildOptimizationResult({ algorithm, selectedCampaigns, budget, executionTimeMs }) {
  const totalCost = selectedCampaigns.reduce((sum, item) => sum + item.cost, 0);
  const totalRevenue = selectedCampaigns.reduce((sum, item) => sum + item.revenue, 0);
  const unusedBudget = budget - totalCost;
  const budgetUtilization =
    budget === 0 ? 0 : Number(((totalCost / budget) * 100).toFixed(2));

  return {
    algorithm,
    selectedCampaigns,
    selectedCampaignIds: selectedCampaigns.map((item) => item.id),
    totalCost,
    totalRevenue,
    unusedBudget,
    remainingBudget: unusedBudget,
    budgetUtilization,
    executionTimeMs,
  };
}

module.exports = {
  DEFAULT_MAX_BUDGET,
  DEFAULT_MAX_DP_CELLS,
  DEFAULT_MAX_BRUTE_FORCE_CAMPAIGNS,
  ValidationError,
  validateOptimizationInput,
  validateDpResourceLimits,
  buildOptimizationResult,
};
