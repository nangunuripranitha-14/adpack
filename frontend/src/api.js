const rawBaseUrl = import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000';
export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '');
export const DEFAULT_REQUEST_TIMEOUT_MS = 15000;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidAlgorithmOutcome(outcome) {
  if (!isPlainObject(outcome)) return false;
  if (!Array.isArray(outcome.selectedResources) || !Array.isArray(outcome.selectedResourceIds)) {
    return false;
  }
  for (const item of outcome.selectedResources) {
    if (
      !isPlainObject(item) ||
      typeof item.id !== 'string' ||
      !isFiniteNumber(item.monthlyCost) ||
      !isFiniteNumber(item.capacity)
    ) {
      return false;
    }
  }
  return (
    isFiniteNumber(outcome.totalCost) &&
    isFiniteNumber(outcome.totalCapacity) &&
    isFiniteNumber(outcome.unusedBudget) &&
    isFiniteNumber(outcome.budgetUtilization) &&
    isFiniteNumber(outcome.executionTimeMs) &&
    (outcome.estimatedSavings === null ||
      outcome.estimatedSavings === undefined ||
      isFiniteNumber(outcome.estimatedSavings))
  );
}

export function validateOptimizeResponse(data) {
  if (!isPlainObject(data)) {
    throw new Error('Optimization response must be a JSON object.');
  }
  if (
    !isFiniteNumber(data.budget) ||
    !isFiniteNumber(data.resourceCount) ||
    typeof data.bruteForceAvailable !== 'boolean' ||
    !isValidAlgorithmOutcome(data.dp) ||
    !isValidAlgorithmOutcome(data.greedy) ||
    !isPlainObject(data.comparison) ||
    !isFiniteNumber(data.comparison.capacityDifference)
  ) {
    throw new Error('Optimization response is missing expected algorithm fields.');
  }
  if (data.bruteForceAvailable && !isValidAlgorithmOutcome(data.bruteForce)) {
    throw new Error('Optimization response is missing expected Brute Force fields.');
  }
  if (
    !data.bruteForceAvailable &&
    data.bruteForce !== null &&
    data.bruteForce !== undefined &&
    !isValidAlgorithmOutcome(data.bruteForce)
  ) {
    throw new Error('Optimization response has an invalid Brute Force payload.');
  }
  return data;
}

export function validateBenchmarkResponse(data) {
  if (
    !isPlainObject(data) ||
    !isPlainObject(data.metadata) ||
    !isFiniteNumber(data.metadata.seed) ||
    !isFiniteNumber(data.metadata.repetitions) ||
    !isFiniteNumber(data.metadata.bruteForceBenchmarkCap) ||
    !Array.isArray(data.comparisons)
  ) {
    throw new Error('Benchmark response is missing expected comparison fields.');
  }

  for (const row of data.comparisons) {
    if (
      !isPlainObject(row) ||
      typeof row.scenarioId !== 'string' ||
      typeof row.label !== 'string' ||
      !isFiniteNumber(row.resourceCount) ||
      !isFiniteNumber(row.budget) ||
      !isFiniteNumber(row.greedyCapacity) ||
      !isFiniteNumber(row.dpCapacity) ||
      !isFiniteNumber(row.capacityGap) ||
      !isFiniteNumber(row.greedyTimeMs) ||
      !isFiniteNumber(row.dpTimeMs) ||
      typeof row.bruteForceSkipped !== 'boolean' ||
      (!row.bruteForceSkipped && !isFiniteNumber(row.bruteForceTimeMs))
    ) {
      throw new Error('Benchmark response contains invalid scenario comparison rows.');
    }
  }

  return data;
}

async function requestJson(path, options = {}) {
  const {
    signal: callerSignal,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    headers: customHeaders,
    ...fetchOptions
  } = options;

  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      const abortErr = new Error('The request was aborted.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timerId =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(customHeaders || {}),
      },
      ...fetchOptions,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      const timeoutError = new Error(
        `Request to CloudWise API timed out after ${Math.max(1, Math.round(timeoutMs / 1000))}s. Please try again.`
      );
      timeoutError.code = 'TIMEOUT_ERROR';
      throw timeoutError;
    }
    if (err?.name === 'AbortError' || callerSignal?.aborted) {
      const abortError = new Error('The request was aborted.');
      abortError.name = 'AbortError';
      throw abortError;
    }
    const networkError = new Error(
      `Unable to reach backend at ${API_BASE_URL}. Make sure the Express server is running.`
    );
    networkError.code = 'NETWORK_ERROR';
    throw networkError;
  } finally {
    if (timerId !== null) clearTimeout(timerId);
    if (callerSignal) callerSignal.removeEventListener('abort', onCallerAbort);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload?.error?.message ||
      `Request failed with status ${response.status}.`;
    const error = new Error(message);
    error.code = payload?.error?.code || 'HTTP_ERROR';
    error.status = response.status;
    throw error;
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error('Received a malformed JSON response from the CloudWise API.');
  }

  return payload;
}

export async function fetchHealth(requestOptions = {}) {
  const data = await requestJson('/api/health', { method: 'GET', ...requestOptions });
  if (typeof data.status !== 'string') {
    throw new Error('Invalid health response from CloudWise API.');
  }
  return data;
}

export async function runOptimize(
  budget,
  resources,
  currentDeploymentCost = null,
  requestOptions = {}
) {
  const body = { budget, resources };
  if (currentDeploymentCost !== null && currentDeploymentCost !== undefined) {
    body.currentDeploymentCost = currentDeploymentCost;
  }

  const data = await requestJson('/api/optimize', {
    method: 'POST',
    body: JSON.stringify(body),
    ...requestOptions,
  });

  return validateOptimizeResponse(data);
}

export async function runBenchmark(config = {}, requestOptions = {}) {
  const data = await requestJson('/api/benchmark', {
    method: 'POST',
    body: JSON.stringify(config),
    ...requestOptions,
  });

  return validateBenchmarkResponse(data);
}
