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
  } catch (err) {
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

  return payload;
}

export function fetchHealth() {
  return requestJson('/api/health', { method: 'GET' });
}

export function runOptimize(budget, campaigns) {
  return requestJson('/api/optimize', {
    method: 'POST',
    body: JSON.stringify({ budget, campaigns }),
  });
}

export function runBenchmark(config = {}) {
  return requestJson('/api/benchmark', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}
