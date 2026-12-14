'use strict';

const DEFAULT_MAX_BUDGET = 1_000_000;
const DEFAULT_MAX_DP_CELLS = 6_000_000;
const DEFAULT_MAX_BRUTE_FORCE_RESOURCES = 20;

const MODEL_ASSUMPTIONS = Object.freeze({
  model: '0/1-knapsack-independent-resources',
  currency: 'INR',
  capacityUnit: 'Capacity Units',
  description:
    'Each resource is treated as an independent optional cloud resource or node selectable at most once (0/1 Knapsack). Capacity is a user-supplied, provider-agnostic integer score in Capacity Units, not derived from CPU or RAM.',
});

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

function normalizeOptionalString(value, fallback, fieldLabel, resourceId) {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`Resource "${resourceId}" must have a non-empty string ${fieldLabel}.`);
  }
  return value.trim();
}

/**
 * Validates and normalizes CloudWise budget, optional currentDeploymentCost baseline,
 * and independent optional cloud resources. Empty arrays and zero budget are valid.
 *
 * @param {number} budget
 * @param {Array<Object>} resources
 * @param {number | null} [currentDeploymentCost]
 * @returns {{ budget: number, currentDeploymentCost: number | null, resources: Array<{ id: string, name: string, provider: string, category: string, monthlyCost: number, capacity: number }> }}
 * @throws {ValidationError}
 */
function validateOptimizationInput(budget, resources, currentDeploymentCost = undefined) {
  if (!Number.isSafeInteger(budget) || budget < 0) {
    throw new ValidationError('Budget must be a non-negative safe integer.');
  }

  let normalizedCurrentCost = null;
  if (currentDeploymentCost !== undefined && currentDeploymentCost !== null) {
    if (!Number.isSafeInteger(currentDeploymentCost) || currentDeploymentCost < 0) {
      throw new ValidationError(
        'currentDeploymentCost must be a non-negative safe integer when provided.'
      );
    }
    normalizedCurrentCost = currentDeploymentCost;
  }

  if (!Array.isArray(resources)) {
    throw new ValidationError('Resources must be an array.');
  }

  const seenIds = new Set();
  const normalizedResources = resources.map((resource, index) => {
    if (!resource || typeof resource !== 'object' || Array.isArray(resource)) {
      throw new ValidationError(`Resource at index ${index} must be a JSON object.`);
    }

    if (typeof resource.id !== 'string' || resource.id.trim().length === 0) {
      throw new ValidationError(`Resource at index ${index} must have a non-empty string id.`);
    }

    const id = resource.id.trim();
    if (seenIds.has(id)) {
      throw new ValidationError(`Duplicate resource ID found: "${id}".`);
    }
    seenIds.add(id);

    const name = normalizeOptionalString(resource.name, id, 'name', id);
    const provider = normalizeOptionalString(resource.provider, 'Unspecified', 'provider', id);
    const category = normalizeOptionalString(resource.category, 'general', 'category', id);

    if (!Number.isSafeInteger(resource.monthlyCost) || resource.monthlyCost <= 0) {
      throw new ValidationError(`Resource "${id}" must have a positive safe-integer monthlyCost.`);
    }

    if (!Number.isSafeInteger(resource.capacity) || resource.capacity < 0) {
      throw new ValidationError(`Resource "${id}" must have a non-negative safe-integer capacity.`);
    }

    return {
      id,
      name,
      provider,
      category,
      monthlyCost: resource.monthlyCost,
      capacity: resource.capacity,
    };
  });

  const maxPossibleCost = normalizedResources.reduce(
    (sum, resource) => sum + BigInt(resource.monthlyCost),
    0n
  );
  if (maxPossibleCost > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ValidationError(
      'Total monthlyCost across resources must not exceed Number.MAX_SAFE_INTEGER.'
    );
  }

  const maxPossibleCapacity = normalizedResources.reduce(
    (sum, resource) => sum + BigInt(resource.capacity),
    0n
  );
  if (maxPossibleCapacity > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ValidationError(
      'Total capacity across resources must not exceed Number.MAX_SAFE_INTEGER.'
    );
  }

  return {
    budget,
    currentDeploymentCost: normalizedCurrentCost,
    resources: normalizedResources,
  };
}

/**
 * Enforces resource bounds before invoking the 2D DP implementation so large
 * budgets cannot allocate excessive memory.
 *
 * @param {number} resourceCount
 * @param {number} budget
 * @param {{ maxBudget?: number, maxCells?: number }} [options]
 */
function validateDpResourceLimits(resourceCount, budget, options = {}) {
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
      `Budget (₹${budget}) exceeds the maximum supported DP budget limit of ₹${maxBudget}.`
    );
  }

  const requiredCells = (resourceCount + 1) * (budget + 1);
  if (requiredCells > maxCells) {
    throw new ValidationError(
      `2D DP table size (${requiredCells} cells for ${resourceCount} resources and budget ₹${budget}) exceeds the safety limit of ${maxCells} cells.`
    );
  }
}

/**
 * Builds a uniform result shape across Brute Force, Greedy, and DP.
 * Estimated savings are computed strictly as `currentDeploymentCost - totalCost`
 * only when a baseline is provided; unused budget is never treated as savings.
 */
function buildOptimizationResult({
  algorithm,
  selectedResources,
  budget,
  currentDeploymentCost = null,
  executionTimeMs,
}) {
  const totalCost = selectedResources.reduce((sum, item) => sum + item.monthlyCost, 0);
  const totalCapacity = selectedResources.reduce((sum, item) => sum + item.capacity, 0);
  const unusedBudget = budget - totalCost;
  const budgetUtilization =
    budget === 0 ? 0 : Number(((totalCost / budget) * 100).toFixed(2));
  const estimatedSavings =
    currentDeploymentCost === null || currentDeploymentCost === undefined
      ? null
      : currentDeploymentCost - totalCost;

  return {
    algorithm,
    selectedResources,
    selectedResourceIds: selectedResources.map((item) => item.id),
    totalCost,
    totalCapacity,
    unusedBudget,
    remainingBudget: unusedBudget,
    budgetUtilization,
    estimatedSavings,
    executionTimeMs,
  };
}

module.exports = {
  DEFAULT_MAX_BUDGET,
  DEFAULT_MAX_DP_CELLS,
  DEFAULT_MAX_BRUTE_FORCE_RESOURCES,
  MODEL_ASSUMPTIONS,
  ValidationError,
  validateOptimizationInput,
  validateDpResourceLimits,
  buildOptimizationResult,
};
