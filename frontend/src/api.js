const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '');

async function requestJson(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch {
    throw new Error(
      `Unable to reach backend at ${API_BASE_URL}. Make sure the Express server is running.`
    );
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

export async function fetchHealth() {
  const data = await requestJson('/api/health', { method: 'GET' });
  if (typeof data.status !== 'string') {
    throw new Error('Invalid health response from CloudWise API.');
  }
  return data;
}

export async function runOptimize(budget, resources, currentDeploymentCost = null) {
  const body = { budget, resources };
  if (currentDeploymentCost !== null && currentDeploymentCost !== undefined) {
    body.currentDeploymentCost = currentDeploymentCost;
  }

  const data = await requestJson('/api/optimize', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  if (!data.dp || !data.greedy || !data.comparison) {
    throw new Error('Optimization response is missing expected algorithm results.');
  }

  return data;
}

export async function runBenchmark(config = {}) {
  const data = await requestJson('/api/benchmark', {
    method: 'POST',
    body: JSON.stringify(config),
  });

  if (!Array.isArray(data.comparisons) || !data.metadata) {
    throw new Error('Benchmark response is missing comparison data.');
  }

  return data;
}
