# AdPack Backend API

Express.js backend service integrating the team's existing **Brute Force**, **Greedy**, and **0/1 Knapsack Dynamic Programming** modules from `../algorithms/` without altering their core algorithm implementations.

---

## 1. Installation & Startup

### Prerequisites
- Node.js `v20+` (verified on `v24.19.0`)

### Install Dependencies
```bash
cd backend
npm install
```

### Environment Variables
Copy `.env.example` to `.env` (loaded automatically on startup by `server.js` without overriding variables already set by your shell or hosting platform):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | HTTP port Express listens on |
| `FRONTEND_ORIGIN` | `*` (if unset) | Comma-separated allowed frontend origin(s) for CORS (e.g. `http://localhost:5173` or deployed URL) |

> `CORS_ORIGIN` is also accepted as a fallback if `FRONTEND_ORIGIN` is not set. Always set `FRONTEND_ORIGIN` explicitly in production.

### Run Server
```bash
npm start
```

### Run Automated Tests
```bash
npm test
```

### Run Reproducible Benchmarks (writes `benchmarks/results.json` & `benchmarks/results.csv`)
```bash
npm run benchmark
```

---

## 2. API Endpoints

### `GET /api/health`
Returns service health and supported algorithms.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "AdPack Backend API",
  "algorithms": ["brute-force", "greedy", "dp"],
  "bruteForceMaxCampaigns": 20,
  "timestamp": "2026-12-11T14:30:00.000Z",
  "uptimeSeconds": 1.24
}
```

---

### `POST /api/optimize`
Runs **Greedy**, **0/1 Knapsack DP**, and **Brute Force** (when `campaigns.length <= 20`) on identical validated inputs.

**Request:**
```json
{
  "budget": 10,
  "campaigns": [
    { "id": "A", "name": "Campaign A", "cost": 6, "revenue": 10 },
    { "id": "B", "name": "Campaign B", "cost": 5, "revenue": 6 },
    { "id": "C", "name": "Campaign C", "cost": 5, "revenue": 6 }
  ]
}
```
> `name` is optional; when omitted, it defaults to `id`. Empty `campaigns: []` and `budget: 0` are valid inputs returning `0` revenue and `[]`.

**Response (`200 OK`):**
```json
{
  "budget": 10,
  "campaignCount": 3,
  "greedy": {
    "algorithm": "greedy",
    "selectedCampaigns": [
      { "id": "A", "name": "Campaign A", "cost": 6, "revenue": 10, "ratio": 1.6667 }
    ],
    "selectedCampaignIds": ["A"],
    "totalCost": 6,
    "totalRevenue": 10,
    "unusedBudget": 4,
    "remainingBudget": 4,
    "budgetUtilization": 60,
    "executionTimeMs": 0.05
  },
  "dp": {
    "algorithm": "dp",
    "selectedCampaigns": [
      { "id": "B", "name": "Campaign B", "cost": 5, "revenue": 6, "ratio": 1.2 },
      { "id": "C", "name": "Campaign C", "cost": 5, "revenue": 6, "ratio": 1.2 }
    ],
    "selectedCampaignIds": ["B", "C"],
    "totalCost": 10,
    "totalRevenue": 12,
    "unusedBudget": 0,
    "remainingBudget": 0,
    "budgetUtilization": 100,
    "executionTimeMs": 0.04
  },
  "bruteForce": {
    "algorithm": "brute-force",
    "selectedCampaigns": [
      { "id": "B", "name": "Campaign B", "cost": 5, "revenue": 6, "ratio": 1.2 },
      { "id": "C", "name": "Campaign C", "cost": 5, "revenue": 6, "ratio": 1.2 }
    ],
    "selectedCampaignIds": ["B", "C"],
    "totalCost": 10,
    "totalRevenue": 12,
    "unusedBudget": 0,
    "remainingBudget": 0,
    "budgetUtilization": 100,
    "executionTimeMs": 0.03
  },
  "bruteForceAvailable": true,
  "bruteForceMessage": null,
  "comparison": {
    "revenueDifference": 2,
    "percentageImprovement": 20,
    "bruteForceRevenueDifference": 0,
    "budgetUtilization": { "greedy": 60, "dp": 100, "bruteForce": 100 },
    "executionTimeMs": { "greedy": 0.05, "dp": 0.04, "bruteForce": 0.03 }
  }
}
```

When `campaigns.length > 20`:
- `bruteForce` is `null`
- `bruteForceAvailable` is `false`
- `bruteForceMessage` explains why Brute Force was skipped (`O(2^n)` limit)
- `greedy` and `dp` still return full results.

---

### `POST /api/benchmark`
Runs controlled, seeded (`mulberry32`) benchmarks across campaign-count scaling, budget scaling, and Assignment Example 2 using algorithm-only timing (`process.hrtime.bigint()` excluding validation, cloning, hydration, and verification). Supports an empty request body for default configuration or an `application/json` body with optional overrides:
- `seed` (integer)
- `warmupRuns` (`0..20`)
- `repetitions` (`1..50`)
- `campaignCounts` (array of integers `1..100`)
- `scalingBudget` (`1..50000`)
- `budgetScalingCampaignCount` (`1..100`)
- `budgetScalingBudgets` (array of integers `1..50000`)

Requests are rejected with `400` if total DP workload exceeds `50,000,000` cell evaluations across all scenarios and runs (`maxTotalWorkCells`). Brute Force is executed only on benchmark scenarios with `n <= 15` and skipped safely on larger datasets.

---

### Error Responses

| Status | `error.code` | Cause |
| :--- | :--- | :--- |
| `400` | `INVALID_JSON` | Malformed JSON request body |
| `400` | `VALIDATION_ERROR` | Missing fields, non-integer/negative values, duplicate IDs, DP memory limits, or excessive benchmark workload |
| `404` | `NOT_FOUND` | Unknown endpoint |
| `413` | `PAYLOAD_TOO_LARGE` | Request body exceeds the `1mb` JSON limit |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Non-JSON `Content-Type` sent to `/api/benchmark` |
| `500` | `INTERNAL_ERROR` | Unexpected server error |

Example (`400 Bad Request`):
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Duplicate campaign ID found: \"A\"."
  }
}
```

---

## 3. Algorithm Limitations & Safety Bounds

- **Brute Force ($O(2^n)$ time):** Exponential in campaign count; capped at `20` campaigns in `/api/optimize` and `15` campaigns in multi-repetition `/api/benchmark` runs.
- **0/1 Knapsack DP ($O(n \times W)$ time & space):** Pseudo-polynomial in integer budget $W$; bounded by `DEFAULT_MAX_BUDGET = 1,000,000` and `DEFAULT_MAX_DP_CELLS = 6,000,000` to keep single-request V8 heap allocations safe on constrained hosts. Because Node.js runs synchronous JS on a single event loop thread, concurrent `/api/optimize` DP calls execute sequentially rather than allocating DP tables in parallel.
- **Greedy ($O(n \log n)$ time):** Fast ratio heuristic; not guaranteed optimal when campaigns are indivisible. Note that the team's `algorithms/greedy.js` comparator uses JavaScript `Number` cross-multiplication (`b.revenue * a.cost - a.revenue * b.cost`), which can lose precision only when `revenue * cost > Number.MAX_SAFE_INTEGER` (exact `BigInt` comparison should be coordinated with the algorithm module owner if huge inputs are expected).
- **Expected Revenue Disclaimer:** All revenue totals represent deterministic expected revenue computed strictly from the supplied campaign inputs, not guaranteed real-world profit.

---

## 4. Frontend Integration Guide

1. Start the backend (`cd backend && npm start`), or configure `PORT` and `FRONTEND_ORIGIN=http://localhost:5173`.
2. In the React frontend, configure `VITE_API_BASE_URL` (default `http://localhost:5000` in development).
3. Send `POST ${VITE_API_BASE_URL}/api/optimize` with `{ budget, campaigns }` (`Content-Type: application/json`).
4. Check `data.bruteForceAvailable` before rendering the Brute Force card; when `false`, display `data.bruteForceMessage` while rendering `data.greedy` and `data.dp`.
5. Handle non-2xx responses by displaying `error.message` from `{ error: { code, message } }`.
